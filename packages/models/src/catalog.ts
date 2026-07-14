import type { Effort, ModelDescriptor, ModelTarget, ProviderId } from '@demobench/shared';
import { targetKey, type ModelTargetKey } from '@demobench/shared';

/**
 * The model catalog.
 *
 * Pricing is USD per million tokens and is the single source of truth for cost
 * estimation. Providers change prices without notice — when a price moves, edit
 * it here and nowhere else. A model that is *not* in this catalog can still be
 * run (the adapters pass `modelId` through verbatim), but its cost will be
 * reported as unpriced rather than guessed.
 *
 * `supportsSamplingParams: false` means the provider rejects `temperature`,
 * `topP`, and `topK` outright. See `packages/models/src/adapters/anthropic.ts`.
 */

/* -------------------------------------------------------------------------- */
/*                                  Anthropic                                  */
/* -------------------------------------------------------------------------- */

const ANTHROPIC_MODELS: ModelDescriptor[] = [
  {
    id: 'claude-opus-4-8',
    provider: 'anthropic',
    name: 'Claude Opus 4.8',
    family: 'Anthropic',
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    pricing: { input: 5, output: 25 },
    supportsStreaming: true,
    reasoning: true,
    // Sampling params removed on Opus 4.7+ — sending them returns HTTP 400.
    supportsSamplingParams: false,
  },
  {
    id: 'claude-opus-4-7',
    provider: 'anthropic',
    name: 'Claude Opus 4.7',
    family: 'Anthropic',
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    pricing: { input: 5, output: 25 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: false,
  },
  {
    id: 'claude-sonnet-5',
    provider: 'anthropic',
    name: 'Claude Sonnet 5',
    family: 'Anthropic',
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    pricing: { input: 3, output: 15 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: false,
  },
  {
    id: 'claude-haiku-4-5-20251001',
    provider: 'anthropic',
    name: 'Claude Haiku 4.5',
    family: 'Anthropic',
    contextWindow: 200_000,
    maxOutputTokens: 64_000,
    pricing: { input: 1, output: 5 },
    supportsStreaming: true,
    reasoning: false,
    // Haiku 4.5 predates the sampling-parameter removal.
    supportsSamplingParams: true,
  },
  {
    id: 'claude-fable-5',
    provider: 'anthropic',
    name: 'Claude Fable 5',
    family: 'Anthropic',
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    pricing: { input: 10, output: 50 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: false,
  },
];

/* -------------------------------------------------------------------------- */
/*                                   OpenAI                                    */
/* -------------------------------------------------------------------------- */

const OPENAI_MODELS: ModelDescriptor[] = [
  {
    id: 'gpt-5',
    provider: 'openai',
    name: 'GPT-5',
    family: 'OpenAI',
    contextWindow: 400_000,
    maxOutputTokens: 128_000,
    pricing: { input: 1.25, output: 10, cachedInput: 0.125 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: false,
  },
  {
    id: 'gpt-5-mini',
    provider: 'openai',
    name: 'GPT-5 mini',
    family: 'OpenAI',
    contextWindow: 400_000,
    maxOutputTokens: 128_000,
    pricing: { input: 0.25, output: 2, cachedInput: 0.025 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: false,
  },
  {
    id: 'gpt-4.1',
    provider: 'openai',
    name: 'GPT-4.1',
    family: 'OpenAI',
    contextWindow: 1_047_576,
    maxOutputTokens: 32_768,
    pricing: { input: 2, output: 8, cachedInput: 0.5 },
    supportsStreaming: true,
    reasoning: false,
    supportsSamplingParams: true,
  },
  {
    id: 'gpt-4o',
    provider: 'openai',
    name: 'GPT-4o',
    family: 'OpenAI',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    pricing: { input: 2.5, output: 10, cachedInput: 1.25 },
    supportsStreaming: true,
    reasoning: false,
    supportsSamplingParams: true,
  },
];

/* -------------------------------------------------------------------------- */
/*                                Google Gemini                                */
/* -------------------------------------------------------------------------- */

const GOOGLE_MODELS: ModelDescriptor[] = [
  {
    id: 'gemini-2.5-pro',
    provider: 'google',
    name: 'Gemini 2.5 Pro',
    family: 'Google',
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    pricing: { input: 1.25, output: 10 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: true,
  },
  {
    id: 'gemini-2.5-flash',
    provider: 'google',
    name: 'Gemini 2.5 Flash',
    family: 'Google',
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    pricing: { input: 0.3, output: 2.5 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: true,
  },
];

/* -------------------------------------------------------------------------- */
/*                                     xAI                                     */
/* -------------------------------------------------------------------------- */

const XAI_MODELS: ModelDescriptor[] = [
  {
    id: 'grok-4',
    provider: 'xai',
    name: 'Grok 4',
    family: 'xAI',
    contextWindow: 256_000,
    maxOutputTokens: 32_000,
    pricing: { input: 3, output: 15 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: true,
  },
  {
    id: 'grok-3',
    provider: 'xai',
    name: 'Grok 3',
    family: 'xAI',
    contextWindow: 131_072,
    maxOutputTokens: 32_000,
    pricing: { input: 3, output: 15 },
    supportsStreaming: true,
    reasoning: false,
    supportsSamplingParams: true,
  },
];

/* -------------------------------------------------------------------------- */
/*                                 OpenRouter                                  */
/* -------------------------------------------------------------------------- */

/**
 * OpenRouter is a gateway, so these entries intentionally duplicate models that
 * also appear under their first-party provider. That duplication is the point:
 * `anthropic:claude-opus-4-8` and `openrouter:anthropic/claude-opus-4-8` are
 * two distinct run targets with different latency and price, and an admin can
 * put both in the same benchmark to compare them.
 */
const OPENROUTER_MODELS: ModelDescriptor[] = [
  {
    id: 'deepseek/deepseek-chat',
    provider: 'openrouter',
    name: 'DeepSeek V3',
    family: 'DeepSeek',
    contextWindow: 64_000,
    maxOutputTokens: 8_192,
    pricing: { input: 0.27, output: 1.1 },
    supportsStreaming: true,
    reasoning: false,
    supportsSamplingParams: true,
  },
  {
    id: 'deepseek/deepseek-r1',
    provider: 'openrouter',
    name: 'DeepSeek R1',
    family: 'DeepSeek',
    contextWindow: 64_000,
    maxOutputTokens: 8_192,
    pricing: { input: 0.55, output: 2.19 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: true,
  },
  {
    id: 'anthropic/claude-opus-4-8',
    provider: 'openrouter',
    name: 'Claude Opus 4.8 (via OpenRouter)',
    family: 'Anthropic',
    contextWindow: 1_000_000,
    maxOutputTokens: 128_000,
    pricing: { input: 5, output: 25 },
    supportsStreaming: true,
    reasoning: true,
    supportsSamplingParams: false,
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    provider: 'openrouter',
    name: 'Llama 3.3 70B',
    family: 'Meta',
    contextWindow: 131_072,
    maxOutputTokens: 16_384,
    pricing: { input: 0.12, output: 0.3 },
    supportsStreaming: true,
    reasoning: false,
    supportsSamplingParams: true,
  },
  {
    id: 'qwen/qwen-2.5-72b-instruct',
    provider: 'openrouter',
    name: 'Qwen 2.5 72B',
    family: 'Alibaba',
    contextWindow: 131_072,
    maxOutputTokens: 16_384,
    pricing: { input: 0.23, output: 0.4 },
    supportsStreaming: true,
    reasoning: false,
    supportsSamplingParams: true,
  },
];

/* -------------------------------------------------------------------------- */
/*                                   Lookups                                   */
/* -------------------------------------------------------------------------- */

export const MODEL_CATALOG: readonly ModelDescriptor[] = [
  ...ANTHROPIC_MODELS,
  ...OPENAI_MODELS,
  ...GOOGLE_MODELS,
  ...XAI_MODELS,
  ...OPENROUTER_MODELS,
];

const BY_KEY = new Map<ModelTargetKey, ModelDescriptor>(
  // A descriptor names the model `id`; a target names it `modelId`. Same value,
  // different field, so the key must be built explicitly.
  MODEL_CATALOG.map((model) => [targetKey({ provider: model.provider, modelId: model.id }), model]),
);

export function findModel(target: Pick<ModelTarget, 'provider' | 'modelId'>): ModelDescriptor | undefined {
  return BY_KEY.get(targetKey(target));
}

/* -------------------------------------------------------------------------- */
/*                                  Thinking                                   */
/* -------------------------------------------------------------------------- */

/**
 * How a model's reasoning mode is controlled on the wire.
 *
 * This exists because *omitting* the thinking parameter does not mean the same
 * thing across the Claude family, and assuming it did cost DemoBench every
 * Sonnet 5 result it ever tried to run: with `thinking` unset, Opus 4.8 answers
 * with thinking off, while Sonnet 5 answers with adaptive thinking *on*. Left on
 * with a 32k output budget, Sonnet 5 spends much of that budget reasoning, gets
 * truncated mid-document, fails HTML extraction, and is recorded as "returned no
 * valid HTML" — a verdict about the token budget wearing the costume of a
 * verdict about the model.
 *
 * So DemoBench never omits it. Every reasoning model is told explicitly whether
 * to think, and the run stores which it chose.
 *
 *   - `adaptive`   — Anthropic's `thinking: {type: 'adaptive'|'disabled'}` plus
 *                    `output_config.effort`. Opus 4.8/4.7, Sonnet 5.
 *   - `always-on`  — thinking cannot be turned off; an explicit `disabled` is a
 *                    400. Effort still applies. Fable 5, Mythos 5.
 *   - `effort`     — OpenAI's `reasoning_effort`, whose lowest setting is the
 *                    off switch. GPT-5 and GPT-5 mini.
 *   - `openrouter` — OpenRouter's own `reasoning: {effort}` object, which it
 *                    normalises onto whichever upstream model it is proxying.
 *   - `budget`     — Gemini's `thinkingConfig.thinkingBudget`, in tokens: 0 is
 *                    off (where the model permits it) and -1 is "you decide".
 *   - `none`       — not a reasoning model, *or* a reasoning model with no knob
 *                    to turn. Every thinking setting is ignored.
 *
 * `none` deliberately covers Grok. Grok 4 reasons, but it rejects
 * `reasoning_effort` outright — only the `grok-3-mini` family and Grok 4.5+ take
 * it — so sending one would fail the request rather than configure it. A model
 * whose reasoning cannot be steered is more honestly described as having no
 * control than as having one that errors.
 */
export type ThinkingControl = 'adaptive' | 'always-on' | 'effort' | 'openrouter' | 'budget' | 'none';

const ADAPTIVE_THINKING = new Set<string>(['claude-opus-4-8', 'claude-opus-4-7', 'claude-sonnet-5']);
const ALWAYS_THINKING = new Set<string>(['claude-fable-5', 'claude-mythos-5']);

/** Grok models that actually accept `reasoning_effort`. Grok 4 is not one of them. */
const XAI_EFFORT = /^grok-(3-mini|4-1|4-3|4-5|5)/;

/**
 * How this target's reasoning mode must be expressed, if at all.
 *
 * A model the catalog does not know by name falls back on the descriptor an
 * admin gave it. An unknown *Claude* is assumed to speak the adaptive interface,
 * since every Anthropic model that still speaks the older one is listed here.
 */
export function thinkingControl(
  target: Pick<ModelTarget, 'provider' | 'modelId'>,
  descriptor?: ModelDescriptor,
): ThinkingControl {
  const model = descriptor ?? findModel(target);
  if (model && !model.reasoning) return 'none';

  switch (target.provider) {
    case 'anthropic':
      if (ALWAYS_THINKING.has(target.modelId)) return 'always-on';
      return ADAPTIVE_THINKING.has(target.modelId) || !model ? 'adaptive' : 'none';

    case 'openai':
      return model?.reasoning ? 'effort' : 'none';

    case 'openrouter':
      return model?.reasoning ? 'openrouter' : 'none';

    case 'google':
      return model?.reasoning ? 'budget' : 'none';

    case 'xai':
      return XAI_EFFORT.test(target.modelId) ? 'effort' : 'none';

    default:
      return 'none';
  }
}

/**
 * DemoBench's effort ladder, mapped onto the one this specific model speaks.
 *
 * The ladder is model-dependent, not merely provider-dependent, and getting it
 * wrong is a 400 rather than a degradation — `gpt-5.6` rejects `minimal`
 * ("Supported values are: 'none', 'low', 'medium', 'high', and 'xhigh'"), while
 * the original GPT-5 rejects `none` and `xhigh`. There is no value that is safe
 * on both, so the model decides which rung it is handed:
 *
 *   - **Legacy** (GPT-5, GPT-5 mini): `minimal` is the floor; there is no
 *     `xhigh`. "Off" therefore means `minimal` — the least thinking on offer,
 *     which is as close to off as the model goes.
 *   - **Modern** (GPT-5.1 and later, and the Grok models that take the
 *     parameter at all): `none` is a real off switch, and `xhigh` exists.
 *
 * `max` has no counterpart on either and is clamped to the highest rung the
 * model does have. Running one notch below what was asked is a smaller lie than
 * a failed request that gets recorded as the model's incompetence.
 */
const LEGACY_OPENAI_EFFORT = /^(gpt-5|gpt-5-mini|o[1-4])(-|$)/;

export function reasoningEffortFor(
  target: Pick<ModelTarget, 'provider' | 'modelId'>,
  effort: Effort,
  enabled: boolean,
): string {
  const legacy = target.provider === 'openai' && LEGACY_OPENAI_EFFORT.test(target.modelId);

  if (!enabled) return legacy ? 'minimal' : 'none';

  switch (effort) {
    case 'low':
    case 'medium':
      return effort;
    case 'high':
      return 'high';
    // xAI's ladder stops at `high`; only OpenAI's newer models go above it.
    case 'xhigh':
    case 'max':
      return legacy || target.provider === 'xai' ? 'high' : 'xhigh';
    default:
      return 'high';
  }
}

export function modelsForProvider(provider: ProviderId): readonly ModelDescriptor[] {
  return MODEL_CATALOG.filter((model) => model.provider === provider && !model.deprecated);
}

/** Groups the catalog by provider, for rendering the admin model picker. */
export function catalogByProvider(): Record<ProviderId, readonly ModelDescriptor[]> {
  return {
    openai: modelsForProvider('openai'),
    anthropic: modelsForProvider('anthropic'),
    google: modelsForProvider('google'),
    openrouter: modelsForProvider('openrouter'),
    xai: modelsForProvider('xai'),
  };
}

/**
 * The output-token ceiling for a request: the operator's requested value,
 * clamped to what the model actually supports. Without this, asking for 32k
 * tokens from Haiku (64k cap) is fine but asking for 32k from GPT-4o (16k cap)
 * is a hard error, and the run would fail for a reason unrelated to the model's
 * ability to do the task.
 *
 * `useModelMaximum` discards the requested number and gives the model its own
 * ceiling instead. It exists because the shared number is what truncates: a
 * model cut off mid-document emits unterminated HTML, fails extraction, and is
 * recorded as having "returned no valid HTML" — a verdict about the cap wearing
 * the costume of a verdict about the model. See `generationParamsSchema`.
 *
 * An unknown model has no ceiling to look up, so the requested value stands. It
 * is the only number we have.
 */
export function resolveMaxOutputTokens(
  target: Pick<ModelTarget, 'provider' | 'modelId'>,
  requested: number,
  descriptor?: ModelDescriptor,
  useModelMaximum = false,
): number {
  const model = descriptor ?? findModel(target);
  if (!model) return requested;
  return useModelMaximum ? model.maxOutputTokens : Math.min(requested, model.maxOutputTokens);
}
