import {
  EMPTY_USAGE,
  ZERO_COST,
  composePrompt,
  deriveRunStatus,
  targetKey,
  toUserMessage,
  type CostBreakdown,
  type GenerationParams,
  type ModelTarget,
  type RunStatus,
  type RunnerEvent,
  type TokenUsage,
} from '@demobench/shared';
import { computeCost, getAdapter, requireCredentials, type CredentialLookup } from '@demobench/models';
// The `/extract` subpath is deliberate: the renderer's root entry exports the
// React `ArtifactFrame`, and the runner is a server module with no JSX support.
import { tryExtractHtml } from '@demobench/renderer/extract';
import { mapWithConcurrency, withTimeout } from '@demobench/utils';

/** One model's outcome. Never throws — a failure is a result, not an exception. */
export interface TargetOutcome {
  target: ModelTarget;
  status: 'succeeded' | 'failed';
  completion: string | null;
  html: string | null;
  usage: TokenUsage;
  cost: CostBreakdown;
  modelVersion: string | null;
  latencyMs: number | null;
  timeToFirstTokenMs: number | null;
  errorMessage: string | null;
  /** True when the provider rejects sampling params and they were omitted. */
  samplingParamsOmitted: boolean;
  startedAt: Date;
  completedAt: Date;
}

export interface RunOutcome {
  status: RunStatus;
  composedPrompt: string;
  outcomes: TargetOutcome[];
  startedAt: Date;
  completedAt: Date;
}

export interface RunOptions {
  prompt: string;
  targets: readonly ModelTarget[];
  params: GenerationParams;
  credentials: CredentialLookup;
  /** Simultaneous in-flight requests. Defaults to running every target at once. */
  concurrency?: number;
  /** Per-target wall-clock ceiling. Defaults to 5 minutes. */
  timeoutMs?: number;
  /** Receives live progress. Used by the admin SSE endpoint. */
  onEvent?: (event: RunnerEvent) => void;
  signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Executes one benchmark run.
 *
 * The invariants that make the result a benchmark rather than a demo:
 *
 *   - The prompt is composed exactly once, before any request is dispatched,
 *     and the identical string is sent to every model. It is returned on the
 *     outcome so it can be stored and shown verbatim.
 *   - Each model gets exactly one request. There is no retry anywhere in this
 *     path — a retried model would be answering a question the others were not
 *     asked. (`retry()` exists in @demobench/utils for infrastructure calls and
 *     is deliberately not used here.)
 *   - One model failing never cancels the others; `mapWithConcurrency` settles
 *     every slot independently.
 */
export async function executeRun(options: RunOptions): Promise<RunOutcome> {
  const {
    prompt,
    targets,
    params,
    credentials,
    concurrency = targets.length,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    onEvent,
    signal,
  } = options;

  const composedPrompt = composePrompt(prompt);
  const startedAt = new Date();

  onEvent?.({
    type: 'run.started',
    runId: '',
    targets: targets.length,
    at: Date.now(),
  });

  const settled = await mapWithConcurrency(targets, concurrency, (target) =>
    runSingleTarget({ target, composedPrompt, params, credentials, timeoutMs, onEvent, signal }),
  );

  const outcomes = settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    // `runSingleTarget` catches everything, so this is defensive only.
    return failedOutcome(targets[index] as ModelTarget, toUserMessage(result.reason), startedAt);
  });

  const status = deriveRunStatus(outcomes);
  const completedAt = new Date();

  onEvent?.({ type: 'run.completed', runId: '', status, at: Date.now() });

  return { status, composedPrompt, outcomes, startedAt, completedAt };
}

interface SingleTargetOptions {
  target: ModelTarget;
  composedPrompt: string;
  params: GenerationParams;
  credentials: CredentialLookup;
  timeoutMs: number;
  onEvent?: (event: RunnerEvent) => void;
  signal?: AbortSignal;
}

async function runSingleTarget(options: SingleTargetOptions): Promise<TargetOutcome> {
  const { target, composedPrompt, params, credentials, timeoutMs, onEvent, signal } = options;
  const key = targetKey(target);
  const startedAt = new Date();

  onEvent?.({ type: 'result.started', targetKey: key, at: Date.now() });

  try {
    const adapter = getAdapter(target.provider);
    // Throws ProviderNotConfiguredError before any network call, so a missing
    // key reads as "not configured" rather than a confusing 401.
    const resolved = requireCredentials(target.provider, credentials);

    let firstTokenSeen = false;
    const result = await withTimeout(
      adapter.generate(
        {
          modelId: target.modelId,
          prompt: composedPrompt,
          params,
          ...(signal ? { signal } : {}),
          onDelta: (text) => {
            if (!firstTokenSeen) {
              firstTokenSeen = true;
              onEvent?.({ type: 'result.first-token', targetKey: key, timeToFirstTokenMs: 0 });
            }
            onEvent?.({ type: 'result.delta', targetKey: key, text });
          },
        },
        resolved,
      ),
      timeoutMs,
      new Error(`${target.provider} exceeded the ${Math.round(timeoutMs / 1000)}s time limit.`),
    );

    const extraction = tryExtractHtml(result.completion);
    const cost = computeCost(target, result.usage);

    // A response with no usable HTML is a failure of the task, even though the
    // API call succeeded. The completion is still stored so it can be inspected.
    if (!extraction) {
      onEvent?.({
        type: 'result.failed',
        targetKey: key,
        error: 'Model returned no valid HTML document.',
        latencyMs: result.latencyMs,
      });
      return {
        target,
        status: 'failed',
        completion: result.completion,
        html: null,
        usage: result.usage,
        cost,
        modelVersion: result.modelVersion,
        latencyMs: result.latencyMs,
        timeToFirstTokenMs: result.timeToFirstTokenMs,
        errorMessage: 'Model returned no valid HTML document.',
        samplingParamsOmitted: result.samplingParamsOmitted,
        startedAt,
        completedAt: new Date(),
      };
    }

    onEvent?.({
      type: 'result.completed',
      targetKey: key,
      usage: result.usage,
      cost,
      latencyMs: result.latencyMs,
      modelVersion: result.modelVersion,
    });

    return {
      target,
      status: 'succeeded',
      completion: result.completion,
      html: extraction.html,
      usage: result.usage,
      cost,
      modelVersion: result.modelVersion,
      latencyMs: result.latencyMs,
      timeToFirstTokenMs: result.timeToFirstTokenMs,
      errorMessage: null,
      samplingParamsOmitted: result.samplingParamsOmitted,
      startedAt,
      completedAt: new Date(),
    };
  } catch (error) {
    const message = toUserMessage(error);
    onEvent?.({ type: 'result.failed', targetKey: key, error: message, latencyMs: 0 });
    return failedOutcome(target, message, startedAt);
  }
}

function failedOutcome(target: ModelTarget, errorMessage: string, startedAt: Date): TargetOutcome {
  return {
    target,
    status: 'failed',
    completion: null,
    html: null,
    usage: EMPTY_USAGE,
    cost: ZERO_COST,
    modelVersion: null,
    latencyMs: null,
    timeToFirstTokenMs: null,
    errorMessage,
    samplingParamsOmitted: false,
    startedAt,
    completedAt: new Date(),
  };
}
