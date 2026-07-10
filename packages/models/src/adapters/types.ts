import type { GenerationParams, ProviderId, TokenUsage } from '@demobench/shared';

/** Resolved credentials for one provider. */
export interface ProviderCredentials {
  apiKey: string;
  /** Overrides the descriptor's default, for proxies and self-hosted gateways. */
  baseUrl?: string;
}

export interface GenerateRequest {
  modelId: string;
  /** Already composed: user prompt + artifact contract + one-shot instruction. */
  prompt: string;
  params: GenerationParams;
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
