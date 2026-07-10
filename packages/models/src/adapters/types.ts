import type {
  ChatMessage,
  GenerationParams,
  ModelDescriptor,
  ProviderId,
  TokenUsage,
} from '@demobench/shared';

/** Resolved credentials for one provider. */
export interface ProviderCredentials {
  apiKey: string;
  /** Overrides the descriptor's default, for proxies and self-hosted gateways. */
  baseUrl?: string;
}

export interface GenerateRequest {
  modelId: string;
  /**
   * The full conversation for this model, already composed — the first user
   * message carries the artifact contract and the mode instruction.
   *
   * A list rather than a string because a run may address follow-up turns to
   * only some of its models, so each model carries its own history. In a
   * one-shot run this is always exactly one user message.
   */
  messages: readonly ChatMessage[];
  /**
   * Optional system prompt. Absent means the model runs on its own defaults,
   * which is not the same as an empty string — an empty system prompt is a
   * present-but-blank instruction, and providers bill it.
   *
   * Deliberately not a `ChatMessage` with `role: 'system'`: Anthropic takes it
   * as a top-level field and Gemini as `systemInstruction`, so only the
   * OpenAI-shaped adapters can express it as a message at all.
   */
  system?: string;
  params: GenerationParams;
  /**
   * Overrides the static catalog for this request.
   *
   * The hosted app stores models in Postgres, where an admin can edit pricing,
   * the output ceiling, and whether the model tolerates `temperature`. Passing
   * the descriptor in means an adapter never has to know where a model was
   * defined. Omitted, the adapter falls back to the built-in catalog, which is
   * what the open-source app and the seed script rely on.
   */
  descriptor?: ModelDescriptor;
  /** Emitted per streamed chunk. Adapters that cannot stream never call it. */
  onDelta?: (text: string) => void;
  signal?: AbortSignal;
}

export interface GenerateResult {
  /** The model's complete text response, before HTML extraction. */
  completion: string;
  usage: TokenUsage;
  /** Version string the provider echoed back; null when it reports none. */
  modelVersion: string | null;
  /** Milliseconds from dispatch to the first streamed token. */
  timeToFirstTokenMs: number | null;
  /** Milliseconds from dispatch to the final token. */
  latencyMs: number;
  /**
   * True when the model rejects sampling parameters, so they were omitted.
   * Surfaced on the result so a comparison never silently claims two models
   * received identical parameters when one of them could not accept them.
   */
  samplingParamsOmitted: boolean;
}

/**
 * Every provider is reached through one of these. Adding a provider means
 * writing one adapter and registering it — nothing else in the codebase
 * branches on provider identity.
 */
export interface ModelAdapter {
  readonly provider: ProviderId;
  generate(request: GenerateRequest, credentials: ProviderCredentials): Promise<GenerateResult>;
}

/** Shared helper so every adapter reports latency the same way. */
export class LatencyTimer {
  private readonly startedAt = performance.now();
  private firstTokenAt: number | null = null;

  markFirstToken(): void {
    this.firstTokenAt ??= performance.now();
  }

  get timeToFirstTokenMs(): number | null {
    return this.firstTokenAt === null ? null : Math.round(this.firstTokenAt - this.startedAt);
  }

  get elapsedMs(): number {
    return Math.round(performance.now() - this.startedAt);
  }
}

/** Normalises a partial usage report into the full shape, filling zeros. */
export function toUsage(input: {
  promptTokens: number;
  completionTokens: number;
  cachedPromptTokens?: number;
  reasoningTokens?: number;
}): TokenUsage {
  const cachedPromptTokens = input.cachedPromptTokens ?? 0;
  const reasoningTokens = input.reasoningTokens ?? 0;
  return {
    promptTokens: input.promptTokens,
    completionTokens: input.completionTokens,
    totalTokens: input.promptTokens + input.completionTokens,
    cachedPromptTokens,
    reasoningTokens,
  };
}
