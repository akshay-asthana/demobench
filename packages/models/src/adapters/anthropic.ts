import Anthropic from '@anthropic-ai/sdk';
import { ProviderRequestError } from '@demobench/shared';
import { findModel, resolveMaxOutputTokens, thinkingControl } from '../catalog';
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
 * Three provider-specific behaviours the generic path cannot express:
 *
 * 1. **Thinking is always stated, never left to the default.** Omitting
 *    `thinking` leaves Opus 4.8/4.7 with thinking off but runs Sonnet 5 with
 *    adaptive thinking *on*, so a run that says nothing has not run its models
 *    alike. Whatever the run chose is sent explicitly — `adaptive` or `disabled`
 *    — along with `output_config.effort` when the model takes one. Fable 5 is
 *    the exception: its thinking cannot be switched off (an explicit `disabled`
 *    is a 400), so the parameter is omitted and it thinks regardless.
 *
 * 2. Safety classifiers can decline a request with a successful HTTP 200 and
 *    `stop_reason: "refusal"`, in which case `content` is empty or partial.
 *    Reading `content[0].text` unconditionally would throw, so the refusal is
 *    checked first and surfaced as a normal failed result — a refusal is itself
 *    a legitimate benchmark outcome.
 *
 * 3. A request that hits the output ceiling returns HTTP 200 with a truncated
 *    document, which fails HTML extraction and reads as model incompetence.
 *    `stop_reason: "max_tokens"` is therefore raised as its own error, naming
 *    the cap, so the operator raises the limit instead of blaming the model.
 *
 * Sampling parameters are never sent, to any Claude. See `GenerationParams`.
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
    const maxTokens = resolveMaxOutputTokens(
      { provider: 'anthropic', modelId: request.modelId },
      request.params.maxOutputTokens,
      descriptor,
      request.params.useModelMaximum,
    );
    const control = thinkingControl({ provider: 'anthropic', modelId: request.modelId }, descriptor);
    const thinks = request.params.thinkingEnabled ?? false;

    // `adaptive` and `output_config` postdate the pinned SDK's types but are
    // accepted on the wire and passed through verbatim, so the extras are cast
    // in rather than dropped. Upgrading the SDK removes the need for the cast,
    // not the fields.
    const reasoning: Record<string, unknown> =
      control === 'adaptive'
        ? {
            thinking: thinks ? { type: 'adaptive' } : { type: 'disabled' },
            ...(thinks ? { output_config: { effort: request.params.effort ?? 'high' } } : {}),
          }
        : control === 'always-on'
          ? { output_config: { effort: request.params.effort ?? 'high' } }
          : {};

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
          ...reasoning,
        } as Anthropic.MessageStreamParams,
        { signal: request.signal },
      );

      stream.on('text', (delta) => {
        timer.markFirstToken();
        request.onDelta?.(delta);
      });

      const message = await stream.finalMessage();

      if (message.stop_reason === 'max_tokens') {
        throw new ProviderRequestError(
          'anthropic',
          undefined,
          `Truncated at the ${maxTokens.toLocaleString()}-token output limit before finishing the document.${
            thinks ? ' Thinking is on for this run and shares that budget.' : ''
          } Raise the output limit and retry.`,
        );
      }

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
        samplingParamsOmitted: true,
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
