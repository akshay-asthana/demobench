import OpenAI from 'openai';
import { PROVIDERS, ProviderRequestError, type ProviderId } from '@demobench/shared';
import { findModel, resolveMaxOutputTokens } from '../catalog';
import {
  LatencyTimer,
  toUsage,
  type GenerateRequest,
  type GenerateResult,
  type ModelAdapter,
  type ProviderCredentials,
} from './types';

/**
 * OpenAI, OpenRouter, and xAI all speak the Chat Completions wire format, so
 * they share one implementation parameterised by base URL and default headers.
 * This is the reason adding a new OpenAI-compatible gateway is a two-line change.
 *
 * Provider-specific handling that still lives here:
 *
 * - `max_completion_tokens` replaces the deprecated `max_tokens`.
 * - Reasoning models (o-series, GPT-5) reject a non-default `temperature`, so
 *   sampling params are gated on the catalog's `supportsSamplingParams`.
 * - `stream_options.include_usage` is required to get a usage report at all
 *   when streaming; without it the final chunk carries no token counts and
 *   every cost in the benchmark would be zero.
 */
function createOpenAICompatibleAdapter(
  provider: ProviderId,
  extraHeaders?: Record<string, string>,
): ModelAdapter {
  return {
    provider,

    async generate(
      request: GenerateRequest,
      credentials: ProviderCredentials,
    ): Promise<GenerateResult> {
      const client = new OpenAI({
        apiKey: credentials.apiKey,
        baseURL: credentials.baseUrl ?? PROVIDERS[provider].baseUrl,
        ...(extraHeaders ? { defaultHeaders: extraHeaders } : {}),
      });

      // The caller's descriptor wins: in the hosted app it comes from the
      // admin-editable models table, which the static catalog cannot know about.
      const descriptor = request.descriptor ?? findModel({ provider, modelId: request.modelId });
      const acceptsSampling = descriptor?.supportsSamplingParams ?? true;
      const maxTokens = resolveMaxOutputTokens(
        { provider, modelId: request.modelId },
        request.params.maxOutputTokens,
        descriptor,
        request.params.useModelMaximum,
      );

      const timer = new LatencyTimer();

      try {
        const stream = await client.chat.completions.create(
          {
            model: request.modelId,
            messages: [
              // The one family that really does take a system *message*.
              ...(request.system ? [{ role: 'system' as const, content: request.system }] : []),
              ...request.messages.map((message) => ({
                role: message.role,
                content: message.content,
              })),
            ],
            max_completion_tokens: maxTokens,
            stream: true,
            // Without this, a streamed response reports no token usage at all.
            stream_options: { include_usage: true },
            ...(acceptsSampling
              ? {
                  temperature: request.params.temperature,
                  ...(request.params.topP !== undefined ? { top_p: request.params.topP } : {}),
                }
              : {}),
            ...(request.params.seed !== undefined ? { seed: request.params.seed } : {}),
          },
          { signal: request.signal },
        );

        let completion = '';
        let modelVersion: string | null = null;
        let usage: GenerateResult['usage'] = toUsage({ promptTokens: 0, completionTokens: 0 });

        for await (const chunk of stream) {
          modelVersion ??= chunk.model ?? null;

          const delta = chunk.choices[0]?.delta?.content;
          if (delta) {
            timer.markFirstToken();
            completion += delta;
            request.onDelta?.(delta);
          }

          // The usage-bearing chunk arrives last and has an empty `choices`.
          if (chunk.usage) {
            usage = toUsage({
              promptTokens: chunk.usage.prompt_tokens,
              completionTokens: chunk.usage.completion_tokens,
              cachedPromptTokens: chunk.usage.prompt_tokens_details?.cached_tokens ?? 0,
              reasoningTokens: chunk.usage.completion_tokens_details?.reasoning_tokens ?? 0,
            });
          }
        }

        return {
          completion,
          usage,
          modelVersion,
          timeToFirstTokenMs: timer.timeToFirstTokenMs,
          latencyMs: timer.elapsedMs,
          samplingParamsOmitted: !acceptsSampling,
        };
      } catch (error) {
        if (error instanceof OpenAI.APIError) {
          throw new ProviderRequestError(provider, error.status, error.message, error);
        }
        throw new ProviderRequestError(
          provider,
          undefined,
          error instanceof Error ? error.message : 'Unknown error',
          error,
        );
      }
    },
  };
}

export const openaiAdapter = createOpenAICompatibleAdapter('openai');

export const xaiAdapter = createOpenAICompatibleAdapter('xai');

/**
 * OpenRouter asks callers to identify themselves; these headers are what make
 * DemoBench runs attributable on their dashboard and are required for the
 * app to appear in their rankings.
 */
export const openrouterAdapter = createOpenAICompatibleAdapter('openrouter', {
  'HTTP-Referer': 'https://demobench.dev',
  'X-Title': 'DemoBench',
});
