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

/**
 * How an answer reached DemoBench.
 *
 *   - `api` — dispatched by the runner. Token counts, latency and cost are
 *     measured, not asserted.
 *   - `pasted` — an operator copied the model's answer out of the provider's own
 *     web UI. This is the only way to benchmark a model whose API refuses the
 *     request, or which has no API at all. Nothing was measured: metrics are
 *     whatever the operator chose to type in, and are null when they typed none.
 *
 * Deliberately **admin-only**. The public comparison renders a pasted artifact
 * exactly like an API one, because for the reader the question is "what did this
 * model produce", and the answer is the same either way. What the public must
 * never see is a *fabricated measurement*, which is why unknown metrics are null
 * rather than zero — see `pastedMetricsSchema`.
 */
export const RESULT_SOURCES = ['api', 'pasted'] as const;
export const resultSourceSchema = z.enum(RESULT_SOURCES);
export type ResultSource = z.infer<typeof resultSourceSchema>;

/**
 * The metrics an operator may supply by hand on a pasted result, and which an
 * admin may hide on any result.
 *
 * All are nullable. A null is "we do not know", and it renders as `NA` — never
 * as `0`, which would be a measurement DemoBench never took.
 */
export const pastedMetricsSchema = z.object({
  promptTokens: z.number().int().nonnegative().nullish(),
  completionTokens: z.number().int().nonnegative().nullish(),
  latencyMs: z.number().int().nonnegative().nullish(),
});
export type PastedMetrics = z.infer<typeof pastedMetricsSchema>;

export const pasteResultSchema = pastedMetricsSchema.extend({
  runId: z.string().min(1),
  provider: providerIdSchema,
  modelId: z.string().min(1),
  /**
   * The model's answer, verbatim. Put through the identical HTML extraction an
   * API answer gets, so a paste with no valid document fails for the same reason
   * and is never quietly privileged over a model that was asked properly.
   */
  completion: z.string().min(1, 'Paste the model’s response first.').max(1_000_000),
});
export type PasteResultInput = z.infer<typeof pasteResultSchema>;

export const setResultStatsVisibleSchema = z.object({
  resultId: z.string().min(1),
  statsVisible: z.boolean(),
});

/**
 * Chooses the artifact that represents a challenge on the Explore grid.
 *
 * `resultId: null` hands the choice back to the automatic rule (most-voted,
 * falling back to the first that worked). Which artifact is on the card and which
 * artifact *won* are separate claims, and this only makes the first one.
 */
export const setBenchmarkPreviewSchema = z.object({
  benchmarkId: z.string().min(1),
  resultId: z.string().min(1).nullable(),
});
export type SetBenchmarkPreviewInput = z.infer<typeof setBenchmarkPreviewSchema>;

/**
 * Files one model's answer into an existing challenge, from whatever run it was
 * produced in. See `saveResultToBenchmark`.
 */
export const saveResultToBenchmarkSchema = z.object({
  resultId: z.string().min(1),
  benchmarkId: z.string().min(1),
});
export type SaveResultToBenchmarkInput = z.infer<typeof saveResultToBenchmarkSchema>;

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
  | {
      type: 'run.completed';
      runId: string;
      status: RunStatus;
      at: number;
      /**
       * The row id each model's answer was stored under, once the turn has been
       * persisted.
       *
       * The live console needs these. Without them a column that has just
       * finished answering knows everything about its result except where it
       * lives, so every admin action keyed on a stored row — filing the answer
       * into a challenge, hiding its stats — is unavailable until the page is
       * reloaded. Absent on the runner's own `run.completed`, which fires before
       * anything is written.
       */
      results?: readonly { targetKey: string; resultId: string }[];
    };
