import { PROVIDERS, ProviderRequestError, type Effort } from '@demobench/shared';
import { findModel, resolveMaxOutputTokens, thinkingControl } from '../catalog';
import {
  LatencyTimer,
  toUsage,
  type GenerateRequest,
  type GenerateResult,
  type ModelAdapter,
  type ProviderCredentials,
} from './types';

/** Shape of a Gemini SSE payload. Only the fields DemoBench reads are typed. */
interface GeminiChunk {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    cachedContentTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  modelVersion?: string;
}

/**
 * Parses an SSE byte stream into decoded `data:` payloads.
 *
 * Written by hand rather than pulled from a library because the only correctness
 * requirement is buffering across chunk boundaries — a single SSE event can be
 * split anywhere, including mid-JSON, and a naive per-chunk `JSON.parse` fails
 * intermittently under exactly the conditions a benchmark run creates.
 */
async function* parseSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex: number;
      while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload && payload !== '[DONE]') yield payload;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** How much of the output budget each effort level lets Gemini spend thinking. */
const EFFORT_FRACTION: Readonly<Record<Effort, number>> = {
  low: 0.1,
  medium: 0.25,
  high: 0.5,
  xhigh: 0.7,
  max: 0.9,
};

/**
 * Google Gemini adapter, over the Generative Language API's SSE endpoint.
 *
 * Gemini reports thinking tokens as `thoughtsTokenCount`, separate from
 * `candidatesTokenCount`. Both are billed as output, so they are summed into
 * `completionTokens` — matching how the other adapters normalise, and keeping
 * the cost comparison across providers honest.
 */
export const googleAdapter: ModelAdapter = {
  provider: 'google',

  async generate(
    request: GenerateRequest,
    credentials: ProviderCredentials,
  ): Promise<GenerateResult> {
    const baseUrl = credentials.baseUrl ?? PROVIDERS.google.baseUrl;
    const descriptor = request.descriptor ?? findModel({ provider: 'google', modelId: request.modelId });
    const maxOutputTokens = resolveMaxOutputTokens(
      { provider: 'google', modelId: request.modelId },
      request.params.maxOutputTokens,
      descriptor,
      request.params.useModelMaximum,
    );

    /*
     * Gemini expresses thinking as a token budget rather than a level: 0 turns
     * it off, -1 hands the decision to the model, and a positive number caps it.
     * DemoBench's effort levels are therefore spent as a *fraction of the output
     * budget* — which is also the honest reading of what effort costs here,
     * since thinking tokens come out of the same allowance as the document.
     *
     * Gemini 2.5 Pro cannot have thinking switched off (a budget of 0 is
     * rejected), so on Pro "off" means the smallest budget it will accept.
     */
    const control = thinkingControl({ provider: 'google', modelId: request.modelId }, descriptor);
    const canDisableThinking = !request.modelId.includes('pro');
    const thinkingConfig =
      control === 'budget'
        ? {
            thinkingConfig: {
              thinkingBudget: request.params.thinkingEnabled
                ? Math.round(maxOutputTokens * EFFORT_FRACTION[request.params.effort ?? 'high'])
                : canDisableThinking
                  ? 0
                  : 128,
            },
          }
        : {};

    const timer = new LatencyTimer();
    const url = `${baseUrl}/models/${encodeURIComponent(request.modelId)}:streamGenerateContent?alt=sse`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': credentials.apiKey,
        },
        body: JSON.stringify({
          // Gemini carries the system prompt outside `contents`, in its own
          // field with no role attached.
          ...(request.system
            ? { systemInstruction: { parts: [{ text: request.system }] } }
            : {}),
          // Gemini names the assistant role `model`; sending `assistant` is a
          // 400. Every other provider here uses the OpenAI role names.
          contents: request.messages.map((message) => ({
            role: message.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: message.content }],
          })),
          generationConfig: { maxOutputTokens, ...thinkingConfig },
        }),
        ...(request.signal ? { signal: request.signal } : {}),
      });
    } catch (error) {
      throw new ProviderRequestError(
        'google',
        undefined,
        error instanceof Error ? error.message : 'Network error',
        error,
      );
    }

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => response.statusText);
      throw new ProviderRequestError('google', response.status, detail.slice(0, 500));
    }

    let completion = '';
    let modelVersion: string | null = null;
    let promptTokens = 0;
    let candidateTokens = 0;
    let cachedTokens = 0;
    let reasoningTokens = 0;

    for await (const payload of parseSSE(response.body)) {
      let chunk: GeminiChunk;
      try {
        chunk = JSON.parse(payload) as GeminiChunk;
      } catch {
        // A malformed frame is not worth aborting a run that is otherwise fine.
        continue;
      }

      modelVersion ??= chunk.modelVersion ?? null;

      for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
        if (part.text) {
          timer.markFirstToken();
          completion += part.text;
          request.onDelta?.(part.text);
        }
      }

      // Usage is cumulative on each chunk; the last one wins.
      if (chunk.usageMetadata) {
        promptTokens = chunk.usageMetadata.promptTokenCount ?? promptTokens;
        candidateTokens = chunk.usageMetadata.candidatesTokenCount ?? candidateTokens;
        cachedTokens = chunk.usageMetadata.cachedContentTokenCount ?? cachedTokens;
        reasoningTokens = chunk.usageMetadata.thoughtsTokenCount ?? reasoningTokens;
      }
    }

    return {
      completion,
      usage: toUsage({
        promptTokens,
        // Thinking tokens bill as output, so they belong in completionTokens.
        completionTokens: candidateTokens + reasoningTokens,
        cachedPromptTokens: cachedTokens,
        reasoningTokens,
      }),
      modelVersion,
      timeToFirstTokenMs: timer.timeToFirstTokenMs,
      latencyMs: timer.elapsedMs,
      samplingParamsOmitted: true,
    };
  },
};
