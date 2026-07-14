import {
  DemoBenchError,
  EMPTY_USAGE,
  ZERO_COST,
  buildMessages,
  composeSystemPrompt,
  composeTurn,
  deriveRunStatus,
  targetKey,
  toUserMessage,
  type ChatMessage,
  type CostBreakdown,
  type GenerationParams,
  type ModelTarget,
  type RunMode,
  type RunStatus,
  type RunnerEvent,
  type TokenUsage,
} from '@demobench/shared';
import {
  catalogModelLookup,
  computeCost,
  getAdapter,
  requireCredentials,
  type CredentialLookup,
  type ModelLookup,
} from '@demobench/models';
// The `/extract` subpath is deliberate: the renderer's root entry exports the
// React `ArtifactFrame`, and the runner is a server module with no JSX support.
import { tryExtractHtml } from '@demobench/renderer/extract';
import { mapWithConcurrency, withTimeout } from '@demobench/utils';

/** One prior exchange between the operator and one specific model. */
export interface HistoryTurn {
  /** The composed prompt as it was actually sent. */
  prompt: string;
  /** The model's answer, or null if that turn failed. */
  completion: string | null;
}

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
  /** True when the provider rejects sampling params, so they were omitted. */
  samplingParamsOmitted: boolean;
  /** How many turns this model had received, including this one. */
  shot: number;
  startedAt: Date;
  completedAt: Date;
}

export interface TurnOutcome {
  status: RunStatus;
  /** The operator's text with the turn's instructions appended. */
  composedPrompt: string;
  outcomes: TargetOutcome[];
  startedAt: Date;
  completedAt: Date;
}

export interface TurnOptions {
  /** The operator's raw text for this turn. */
  prompt: string;
  mode: RunMode;
  /** 0 for the first turn. Only turn 0 carries the artifact contract. */
  turnIndex: number;
  /** The models this turn is addressed to — not necessarily all of the run's. */
  targets: readonly ModelTarget[];
  /**
   * The operator's system prompt, or absent for none.
   *
   * Not the string that goes on the wire. The benchmark's own rules — the
   * artifact contract, the reserved Escape key, the one-shot promise — are
   * always sent as a system prompt, and this text is appended below them by
   * `composeSystemPrompt`. So "no system prompt" means "no *operator* system
   * prompt": every model is still told the rules of the benchmark, and told them
   * exactly once.
   */
  system?: string;
  /** Prior exchanges, per target key. Absent means the model is new to this run. */
  history?: ReadonlyMap<string, readonly HistoryTurn[]>;
  params: GenerationParams;
  credentials: CredentialLookup;
  /** Resolves pricing and capabilities. Defaults to the static catalog. */
  models?: ModelLookup;
  /** Simultaneous in-flight requests. Defaults to running every target at once. */
  concurrency?: number;
  /** Per-target wall-clock ceiling. Defaults to 5 minutes. */
  timeoutMs?: number;
  /** Receives live progress, including every streamed token. */
  onEvent?: (event: RunnerEvent) => void;
  signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Executes one turn of a run.
 *
 * The invariants that make the result a benchmark rather than a demo:
 *
 *   - The prompt is composed exactly once, before any request is dispatched,
 *     and the identical string goes to every model addressed by this turn. It
 *     is returned on the outcome so it can be stored and shown verbatim.
 *   - A model gets exactly one request per turn. There is no automatic retry
 *     anywhere in this path. An operator may retry a target explicitly, which
 *     records a new attempt rather than overwriting the old one — see
 *     `RETRY_REASONS`. (`retry()` in @demobench/utils is for infrastructure
 *     calls and is deliberately not used here.)
 *   - One model failing never cancels the others; `mapWithConcurrency` settles
 *     every slot independently.
 *
 * In a `one-shot` run this is called exactly once and `history` is empty. In a
 * `conversation` run it is called per turn, and each model sees only the turns
 * it was addressed by.
 */
export async function executeTurn(options: TurnOptions): Promise<TurnOutcome> {
  const {
    prompt,
    mode,
    turnIndex,
    targets,
    history,
    system,
    params,
    credentials,
    models = catalogModelLookup,
    concurrency = targets.length,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    onEvent,
    signal,
  } = options;

  if (mode === 'one-shot' && turnIndex > 0) {
    // Guards the premise. A one-shot run told its models there would be no
    // follow-up; sending one would make that statement false after the fact.
    throw new Error('A one-shot run cannot take a second turn. Start the run in conversation mode.');
  }

  const composedPrompt = composeTurn(prompt, mode, turnIndex);
  const startedAt = new Date();

  onEvent?.({ type: 'run.started', runId: '', targets: targets.length, at: Date.now() });

  const settled = await mapWithConcurrency(targets, concurrency, (target) =>
    executeTarget({
      target,
      composedPrompt,
      history: history?.get(targetKey(target)) ?? [],
      mode,
      ...(system ? { system } : {}),
      params,
      credentials,
      models,
      timeoutMs,
      ...(onEvent ? { onEvent } : {}),
      ...(signal ? { signal } : {}),
    }),
  );

  const outcomes = settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    // `executeTarget` catches everything, so this is defensive only.
    return failedOutcome(targets[index] as ModelTarget, toUserMessage(result.reason), startedAt, 1);
  });

  const status = deriveRunStatus(outcomes);
  const completedAt = new Date();

  onEvent?.({ type: 'run.completed', runId: '', status, at: Date.now() });

  return { status, composedPrompt, outcomes, startedAt, completedAt };
}

/**
 * The one-shot entry point, for callers that never need conversation mode — the
 * open-source app, and anything that predates turns.
 */
export async function executeRun(
  options: Omit<TurnOptions, 'mode' | 'turnIndex' | 'history'>,
): Promise<TurnOutcome> {
  return executeTurn({ ...options, mode: 'one-shot', turnIndex: 0 });
}

export interface TargetOptions {
  target: ModelTarget;
  /** Already composed for this turn. Never re-composed here. */
  composedPrompt: string;
  history: readonly HistoryTurn[];
  /** Decides which promise the system prompt makes about follow-ups. */
  mode?: RunMode;
  /** The operator's system prompt. The benchmark's rules are added around it. */
  system?: string;
  params: GenerationParams;
  credentials: CredentialLookup;
  models: ModelLookup;
  timeoutMs: number;
  onEvent?: (event: RunnerEvent) => void;
  signal?: AbortSignal;
}

/**
 * Dispatches one model's request.
 *
 * Exported because an operator-initiated retry must travel the exact same path
 * as a first attempt — same composition, same message list, same extraction. A
 * retry that took a different route would not be re-running the benchmark; it
 * would be running a different one.
 */
export async function executeTarget(options: TargetOptions): Promise<TargetOutcome> {
  const {
    target,
    composedPrompt,
    history,
    mode = 'one-shot',
    system,
    params,
    credentials,
    models,
    timeoutMs,
    onEvent,
    signal,
  } = options;

  // The rules of the benchmark are always sent, whether or not the operator gave
  // a system prompt of their own — and they are sent *here*, so that a retry and
  // a model added months later travel the identical path and hear the identical
  // brief as the models that answered first.
  const systemPrompt = composeSystemPrompt(mode, system);
  const key = targetKey(target);
  const startedAt = new Date();
  const shot = history.length + 1;

  onEvent?.({ type: 'result.started', targetKey: key, at: Date.now() });

  try {
    const adapter = getAdapter(target.provider);
    // Throws ProviderNotConfiguredError before any network call, so a missing
    // key reads as "not configured" rather than a confusing 401.
    const resolved = requireCredentials(target.provider, credentials);
    const descriptor = models(target);

    const messages: ChatMessage[] = buildMessages(history, composedPrompt);

    let firstTokenSeen = false;
    const result = await withTimeout(
      adapter.generate(
        {
          modelId: target.modelId,
          messages,
          system: systemPrompt,
          params,
          ...(descriptor ? { descriptor } : {}),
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
      // A `DemoBenchError`, not a bare `Error`: `toUserMessage` only trusts the
      // former, so a plain one is stored against the result as "Something went
      // wrong. Please try again." — which is how a five-minute timeout came to
      // be indistinguishable from a rejected request, and left an operator
      // debugging a model that had in fact simply run long.
      new DemoBenchError(
        'PROVIDER_TIMEOUT',
        `${target.provider} exceeded the ${Math.round(timeoutMs / 1000)}s time limit.`,
        {
          userMessage: `${target.provider} did not finish within ${Math.round(timeoutMs / 60_000)} minutes. Thinking and a high output limit both make this more likely.`,
        },
      ),
    );

    const extraction = tryExtractHtml(result.completion);
    const cost = computeCost(target, result.usage, descriptor);

    // A response with no usable HTML is a failure of the task, even though the
    // API call succeeded. The completion is still stored so it can be inspected,
    // and so the operator can judge whether it is worth a retry.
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
        shot,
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
      shot,
      startedAt,
      completedAt: new Date(),
    };
  } catch (error) {
    const message = toUserMessage(error);
    onEvent?.({ type: 'result.failed', targetKey: key, error: message, latencyMs: 0 });
    return failedOutcome(target, message, startedAt, shot);
  }
}

function failedOutcome(
  target: ModelTarget,
  errorMessage: string,
  startedAt: Date,
  shot: number,
): TargetOutcome {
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
    shot,
    startedAt,
    completedAt: new Date(),
  };
}
