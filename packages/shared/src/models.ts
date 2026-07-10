import { z } from 'zod';
import { providerIdSchema, type ProviderId } from './providers';

/**
 * Per-million-token pricing, in USD. `cachedInput` and `reasoning` are optional
 * because most providers do not bill them separately.
 */
export const pricingSchema = z.object({
  input: z.number().nonnegative(),
  output: z.number().nonnegative(),
  cachedInput: z.number().nonnegative().optional(),
  reasoning: z.number().nonnegative().optional(),
});
export type Pricing = z.infer<typeof pricingSchema>;

export const modelDescriptorSchema = z.object({
  /** Provider-native model id, exactly as the wire API expects it. */
  id: z.string().min(1),
  provider: providerIdSchema,
  name: z.string().min(1),
  /** The lab that actually trained the model, which is not always the provider. */
  family: z.string().min(1),
  contextWindow: z.number().int().positive(),
  maxOutputTokens: z.number().int().positive(),
  pricing: pricingSchema,
  supportsStreaming: z.boolean(),
  /** Reasoning models may need a higher token ceiling and bill thinking tokens. */
  reasoning: z.boolean(),
  /**
   * Whether the model accepts `temperature` / `topP` / `topK`.
   *
   * Frontier Anthropic models (Opus 4.8/4.7, Sonnet 5, Fable 5) removed these
   * and return HTTP 400 if they are sent. DemoBench's contract is that every
   * model in a run receives the same generation parameters, so the adapters
   * omit sampling params for models that reject them and record that fact on
   * the result rather than silently failing the run.
   */
  supportsSamplingParams: z.boolean(),
  releasedAt: z.string().optional(),
  deprecated: z.boolean().optional(),
});
export type ModelDescriptor = z.infer<typeof modelDescriptorSchema>;

/**
 * A model *target* is the unit the runner acts on: a `(provider, modelId)` pair.
 *
 * This composite key is deliberate. `claude-opus-4-6` reached through Anthropic
 * directly and the same model reached through OpenRouter are two distinct
 * targets — different latency, different price, sometimes different quantisation
 * — and DemoBench must be able to put both in the same run and compare them.
 * Anything keyed on model id alone would collapse them, so nothing is.
 */
export const modelTargetSchema = z.object({
  provider: providerIdSchema,
  modelId: z.string().min(1),
  /** Optional operator-supplied label to disambiguate in the UI. */
  label: z.string().max(60).optional(),
});
export type ModelTarget = z.infer<typeof modelTargetSchema>;

/** Stable string form, safe as a React key, DB column, and URL segment. */
export type ModelTargetKey = `${ProviderId}:${string}`;

export function targetKey(target: Pick<ModelTarget, 'provider' | 'modelId'>): ModelTargetKey {
  return `${target.provider}:${target.modelId}`;
}

export function parseTargetKey(key: string): ModelTarget {
  const separator = key.indexOf(':');
  if (separator === -1) {
    throw new Error(`Malformed model target key: "${key}" (expected "provider:modelId")`);
  }
  const provider = providerIdSchema.parse(key.slice(0, separator));
  const modelId = key.slice(separator + 1);
  if (!modelId) {
    throw new Error(`Malformed model target key: "${key}" (empty modelId)`);
  }
  return { provider, modelId };
}

export function targetsEqual(a: ModelTarget, b: ModelTarget): boolean {
  return a.provider === b.provider && a.modelId === b.modelId;
}

/**
 * Display name for a target. When the same model id is reachable through more
 * than one provider in the same collection, the provider is appended so the two
 * rows are never ambiguous.
 */
export function targetDisplayName(
  target: ModelTarget,
  descriptor: ModelDescriptor | undefined,
  siblings: readonly ModelTarget[] = [],
): string {
  if (target.label) return target.label;
  const base = descriptor?.name ?? target.modelId;
  const duplicated = siblings.filter((s) => s.modelId === target.modelId).length > 1;
  return duplicated ? `${base} (${target.provider})` : base;
}
