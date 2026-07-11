import Anthropic from '@anthropic-ai/sdk';
import { ProviderRequestError } from '@demobench/shared';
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
 * Anthropic adapter.
 *
 * Two provider-specific behaviours the generic path cannot express:
 *
 * 1. `temperature` / `top_p` / `top_k` were removed on Opus 4.8, Opus 4.7,
 *    Sonnet 5, and Fable 5 — sending any of them returns HTTP 400. The catalog
 *    marks those models `supportsSamplingParams: false` and we omit the fields.
 *
 * 2. Safety classifiers can decline a request with a successful HTTP 200 and
 *    `stop_reason: "refusal"`, in which case `content` is empty or partial.
 *    Reading `content[0].text` unconditionally would throw, so the refusal is
 *    checked first and surfaced as a normal failed result — a refusal is itself
 *    a legitimate benchmark outcome.
 *
 * Thinking is deliberately left unset. On Opus 4.8/4.7 that means the model runs
 * without extended thinking, which keeps the one-shot artifact task comparable
 * across providers that have no thinking mode at all.
 */
export const anthropicAdapter: ModelAdapter = {
  provider: 'anthropic',

  async generate(
    request: GenerateRequest,
    credentials: ProviderCredentials,
  ): Promise<GenerateResult> {
    const client = new Anthropic({
      apiKey: credentials.apiKey,
      ...(credentials.baseUrl ? { baseURL: credentials.baseUrl } : {}),
    });

    const descriptor = request.descriptor ?? findModel({ provider: 'anthropic', modelId: request.modelId });
    // Defaults to false for Anthropic: the frontier models reject sampling
    // params, so an unknown Claude model is assumed to be one of them.
    const acceptsSampling = descriptor?.supportsSamplingParams ?? false;
    const maxTokens = resolveMaxOutputTokens(
      { provider: 'anthropic', modelId: request.modelId },
      request.params.maxOutputTokens,
      descriptor,
      request.params.useModelMaximum,
    );

    const timer = new LatencyTimer();

    try {
      const stream = client.messages.stream(
        {
          model: request.modelId,
          max_tokens: maxTokens,
          // Anthropic takes the system prompt as a top-level field, never as a
          // message with `role: 'system'` — sending one is a 400.
          ...(request.system ? { system: request.system } : {}),
          messages: request.messages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
          // Only forward sampling params to models that still accept them.
          ...(acceptsSampling
            ? {
                temperature: request.params.temperature,
                ...(request.params.topP !== undefined ? { top_p: request.params.topP } : {}),
              }
            : {}),
        },
        { signal: request.signal },
      );

      stream.on('text', (delta) => {
        timer.markFirstToken();
        request.onDelta?.(delta);
      });

      const message = await stream.finalMessage();

      if (message.stop_reason === 'refusal') {
        // `stop_details` is populated only on refusals and is not yet in the
        // SDK's `Message` type, so it is read through a narrow local shape
        // rather than widened to `any`.
        const { stop_details: details } = message as unknown as {
          stop_details?: { category?: string | null } | null;
        };
        throw new ProviderRequestError(
          'anthropic',
          undefined,
          `Model declined the request (category: ${details?.category ?? 'unspecified'}).`,
        );
      }

      const completion = message.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');

      return {
        completion,
        usage: toUsage({
          promptTokens: message.usage.input_tokens,
          completionTokens: message.usage.output_tokens,
          cachedPromptTokens: message.usage.cache_read_input_tokens ?? 0,
        }),
        modelVersion: message.model,
        timeToFirstTokenMs: timer.timeToFirstTokenMs,
        latencyMs: timer.elapsedMs,
        samplingParamsOmitted: !acceptsSampling,
      };
    } catch (error) {
      if (error instanceof ProviderRequestError) throw error;
      if (error instanceof Anthropic.APIError) {
        throw new ProviderRequestError('anthropic', error.status, error.message, error);
      }
      throw new ProviderRequestError(
        'anthropic',
        undefined,
        error instanceof Error ? error.message : 'Unknown error',
        error,
      );
    }
  },
};
