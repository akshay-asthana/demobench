import OpenAI from 'openai';
import { PROVIDERS, ProviderRequestError, type ProviderId } from '@demobench/shared';
import { findModel, reasoningEffortFor, resolveMaxOutputTokens, thinkingControl } from '../catalog';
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
 * - `stream_options.include_usage` is required to get a usage report at all
 *   when streaming; without it the final chunk carries no token counts and
 *   every cost in the benchmark would be zero.
 * - **Reasoning is spelled three different ways.** OpenAI takes a top-level
 *   `reasoning_effort` string; OpenRouter takes a `reasoning: {effort}` object
 *   that it normalises onto whatever upstream model it is proxying; and xAI
 *   takes `reasoning_effort` on *some* models and returns an error on the rest —
 *   Grok 4 reasons but rejects the parameter outright. `thinkingControl` decides
 *   which of the three a target speaks, and a target that speaks none is sent
 *   nothing rather than something it will refuse.
 *
 * Sampling parameters are never sent. See `GenerationParams`.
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
      const maxTokens = resolveMaxOutputTokens(
        { provider, modelId: request.modelId },
        request.params.maxOutputTokens,
        descriptor,
        request.params.useModelMaximum,
      );

      const control = thinkingControl({ provider, modelId: request.modelId }, descriptor);
      const thinks = request.params.thinkingEnabled ?? false;
      const effort = request.params.effort ?? 'high';

      // OpenRouter speaks DemoBench's vocabulary exactly — it accepts `xhigh`
      // and `max` and normalises them per upstream model — so the levels pass
      // through unmapped. OpenAI and xAI each have a shorter, model-specific
      // ladder, so `reasoningEffortFor` picks the rung that model actually has.
      const reasoning: Record<string, unknown> =
        control === 'openrouter'
          ? { reasoning: thinks ? { effort } : { enabled: false } }
          : control === 'effort'
            ? {
                reasoning_effort: reasoningEffortFor(
                  { provider, modelId: request.modelId },
                  effort,
                  thinks,
                ),
              }
            : {};

      const timer = new LatencyTimer();

      try {
        const stream = await client.chat.completions.create(
          {
            model: request.modelId,
            ...reasoning,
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
            // OpenRouter's `reasoning` object is not in the OpenAI SDK's types —
            // it is a gateway extension the SDK forwards untouched.
          } as OpenAI.Chat.ChatCompletionCreateParamsStreaming,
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
          samplingParamsOmitted: true,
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
