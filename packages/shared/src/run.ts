import { z } from 'zod';
import { providerIdSchema } from './providers';
import { modelTargetSchema } from './models';

/* -------------------------------------------------------------------------- */
/*                               Token accounting                              */
/* -------------------------------------------------------------------------- */

/**
 * Normalised across providers. Providers disagree on whether `totalTokens`
 * includes reasoning tokens; the adapters normalise so that here it always does.
 */
export const tokenUsageSchema = z.object({
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  /** Prompt tokens served from the provider's cache, billed at a lower rate. */
  cachedPromptTokens: z.number().int().nonnegative().default(0),
  /** Thinking tokens. Billed as output by every provider that reports them. */
  reasoningTokens: z.number().int().nonnegative().default(0),
});
export type TokenUsage = z.infer<typeof tokenUsageSchema>;

export const EMPTY_USAGE: TokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  cachedPromptTokens: 0,
  reasoningTokens: 0,
};

/** USD, broken out so the UI can explain a number instead of just showing it. */
export const costBreakdownSchema = z.object({
  inputCost: z.number().nonnegative(),
  outputCost: z.number().nonnegative(),
  totalCost: z.number().nonnegative(),
  /** False when the model is missing from the pricing table. */
  priced: z.boolean(),
});
export type CostBreakdown = z.infer<typeof costBreakdownSchema>;

export const ZERO_COST: CostBreakdown = {
  inputCost: 0,
  outputCost: 0,
  totalCost: 0,
  priced: false,
};

/* -------------------------------------------------------------------------- */
/*                                Run lifecycle                                */
/* -------------------------------------------------------------------------- */

export const RUN_STATUSES = ['queued', 'running', 'succeeded', 'partial', 'failed'] as const;
export const runStatusSchema = z.enum(RUN_STATUSES);
export type RunStatus = z.infer<typeof runStatusSchema>;

export const RESULT_STATUSES = ['queued', 'streaming', 'succeeded', 'failed'] as const;
export const resultStatusSchema = z.enum(RESULT_STATUSES);
export type ResultStatus = z.infer<typeof resultStatusSchema>;

/* -------------------------------------------------------------------------- */
/*                                   Retries                                   */
/* -------------------------------------------------------------------------- */

/**
 * Why a model was asked a second time.
 *
 * Every DemoBench prompt ends with "There will be no follow-up prompts, retries,
 * or corrections." A retry is therefore not a neutral act, and the two reasons
 * below are not morally equivalent:
 *
 *   - `transport` — the request never produced an answer. A 429, a 500, a
 *     timeout, a dropped socket. The model did not get its one shot, so giving
 *     it one does not advantage it over its peers.
 *   - `invalid-output` — the model answered, and the answer was unusable. The
 *     model *did* get its shot and missed. Retrying is sometimes the right call
 *     (a truncated document, an obvious transient glitch), but it hands this
 *     model a second attempt its peers never received.
 *
 * Neither reason is hidden. `attempt` is stored on the result and rendered on
 * the public comparison, so a re-rolled answer can always be told apart from a
 * first one. The alternative — quietly overwriting attempt 1 — would let the
 * leaderboard report best-of-N as if it were one-shot.
 */
export const RETRY_REASONS = ['transport', 'invalid-output'] as const;
export const retryReasonSchema = z.enum(RETRY_REASONS);
export type RetryReason = z.infer<typeof retryReasonSchema>;

export const RETRY_REASON_LABELS: Readonly<Record<RetryReason, string>> = {
  transport: 'Request failed before the model answered',
  'invalid-output': 'Model answered, but the output was unusable',
};

/** True when this result is a re-roll rather than the model's first attempt. */
export function isRetried(result: Pick<{ attempt: number }, 'attempt'>): boolean {
  return result.attempt > 1;
}

export const retryTargetSchema = z.object({
  runId: z.string().min(1),
  provider: providerIdSchema,
  modelId: z.string().min(1),
  reason: retryReasonSchema,
});

/** One model's answer within a run. */
export const runResultSchema = z.object({
  id: z.string(),
  runId: z.string(),
  provider: providerIdSchema,
  modelId: z.string(),
  /** Version string the provider echoed back, which can differ from `modelId`. */
  modelVersion: z.string().nullable(),
  status: resultStatusSchema,
  /** The model's full text response, before HTML extraction. */
  completion: z.string().nullable(),
  /** The extracted, sanitised single-file HTML artifact. */
  html: z.string().nullable(),
  usage: tokenUsageSchema,
  cost: costBreakdownSchema,
  /** Wall-clock milliseconds from request dispatch to final token. */
  latencyMs: z.number().int().nonnegative().nullable(),
  /** Milliseconds to first streamed token. Null when the adapter did not stream. */
  timeToFirstTokenMs: z.number().int().nonnegative().nullable(),
  errorMessage: z.string().nullable(),
  /** 1 for a first answer. Anything higher was re-rolled; see `RETRY_REASONS`. */
  attempt: z.number().int().positive(),
  retryReason: retryReasonSchema.nullable(),
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
});
export type RunResult = z.infer<typeof runResultSchema>;

export const runSchema = z.object({
  id: z.string(),
  /** Null until the run is saved. A run exists the moment money is spent on it. */
  benchmarkId: z.string().nullable(),
  status: runStatusSchema,
  targets: z.array(modelTargetSchema),
  /** Exactly what was sent on the wire, one-shot instruction included. */
  composedPrompt: z.string(),
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
  createdAt: z.date(),
});
export type Run = z.infer<typeof runSchema>;

/**
 * A run is `succeeded` only when every target succeeded, `failed` only when
 * every target failed, and `partial` in between. Partial runs are still
 * publishable — a model failing to produce valid HTML is itself a result.
 */
export function deriveRunStatus(results: readonly Pick<RunResult, 'status'>[]): RunStatus {
  if (results.length === 0) return 'queued';
  if (results.some((r) => r.status === 'queued' || r.status === 'streaming')) return 'running';
  const succeeded = results.filter((r) => r.status === 'succeeded').length;
  if (succeeded === results.length) return 'succeeded';
  if (succeeded === 0) return 'failed';
  return 'partial';
}

/* -------------------------------------------------------------------------- */
/*                              Streaming events                               */
/* -------------------------------------------------------------------------- */

/** Emitted by the runner over SSE so the admin UI can render live progress. */
export type RunnerEvent =
  /**
   * Sent before the first token. The client needs the run id immediately: the
   * run row already exists, already costs money, and must be recoverable if the
   * browser tab dies mid-stream.
   */
  | { type: 'run.created'; runId: string; turnId: string; turnIndex: number }
  | { type: 'run.started'; runId: string; targets: number; at: number }
  | { type: 'result.started'; targetKey: string; at: number }
  | { type: 'result.delta'; targetKey: string; text: string }
  | { type: 'result.first-token'; targetKey: string; timeToFirstTokenMs: number }
  | {
      type: 'result.completed';
      targetKey: string;
      usage: TokenUsage;
      cost: CostBreakdown;
      latencyMs: number;
      modelVersion: string | null;
    }
  | { type: 'result.failed'; targetKey: string; error: string; latencyMs: number }
  | { type: 'run.completed'; runId: string; status: RunStatus; at: number };
