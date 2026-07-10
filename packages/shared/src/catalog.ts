import { z } from 'zod';
import { providerIdSchema, type ProviderId } from './providers';
import { pricingSchema, type ModelDescriptor, type ModelTarget } from './models';

/* -------------------------------------------------------------------------- */
/*                                   Vendors                                   */
/* -------------------------------------------------------------------------- */

/**
 * The lab that *trained* a model, which is not the same thing as the provider
 * that serves it.
 *
 * `Anthropic` is the vendor of Claude Opus 4.8; you can reach that model through
 * the `anthropic` provider or through the `openrouter` provider. Conflating the
 * two is what makes a comparison table lie: it would show a Claude model wearing
 * an OpenRouter badge, and you could no longer tell which lab's model you were
 * looking at. So the vendor drives the icon and the grouping, and the provider
 * drives which API key is spent.
 */
export const VENDOR_IDS = [
  'openai',
  'anthropic',
  'google',
  'xai',
  'deepseek',
  'meta',
  'mistral',
  'qwen',
  'moonshotai',
  'minimax',
  'zai',
  'nvidia',
  'cohere',
  'ibm',
  'tencent',
  'stepfun',
  'poolside',
  'aionlabs',
  'nexagi',
  'inclusionai',
  'perceptron',
  'openrouter',
  'other',
] as const;

export const vendorIdSchema = z.enum(VENDOR_IDS);
export type VendorId = z.infer<typeof vendorIdSchema>;

export interface VendorDescriptor {
  readonly id: VendorId;
  readonly name: string;
  /** Brand hex, used for the chip beside a model name. */
  readonly accent: string;
}

export const VENDORS: Readonly<Record<VendorId, VendorDescriptor>> = {
  openai: { id: 'openai', name: 'OpenAI', accent: '#10a37f' },
  anthropic: { id: 'anthropic', name: 'Anthropic', accent: '#d97757' },
  google: { id: 'google', name: 'Google', accent: '#4285f4' },
  xai: { id: 'xai', name: 'xAI', accent: '#e5e7eb' },
  deepseek: { id: 'deepseek', name: 'DeepSeek', accent: '#4d6bfe' },
  meta: { id: 'meta', name: 'Meta', accent: '#0064e0' },
  mistral: { id: 'mistral', name: 'Mistral', accent: '#fa520f' },
  qwen: { id: 'qwen', name: 'Qwen', accent: '#6f42c1' },
  moonshotai: { id: 'moonshotai', name: 'MoonshotAI', accent: '#111827' },
  minimax: { id: 'minimax', name: 'MiniMax', accent: '#ef4444' },
  zai: { id: 'zai', name: 'Z.ai', accent: '#2563eb' },
  nvidia: { id: 'nvidia', name: 'NVIDIA', accent: '#76b900' },
  cohere: { id: 'cohere', name: 'Cohere', accent: '#d18ee2' },
  ibm: { id: 'ibm', name: 'IBM', accent: '#0f62fe' },
  tencent: { id: 'tencent', name: 'Tencent', accent: '#1e88e5' },
  stepfun: { id: 'stepfun', name: 'StepFun', accent: '#334155' },
  poolside: { id: 'poolside', name: 'Poolside', accent: '#7c3aed' },
  aionlabs: { id: 'aionlabs', name: 'AionLabs', accent: '#64748b' },
  nexagi: { id: 'nexagi', name: 'Nex AGI', accent: '#0ea5e9' },
  inclusionai: { id: 'inclusionai', name: 'inclusionAI', accent: '#f59e0b' },
  perceptron: { id: 'perceptron', name: 'Perceptron', accent: '#94a3b8' },
  openrouter: { id: 'openrouter', name: 'OpenRouter', accent: '#8b5cf6' },
  other: { id: 'other', name: 'Other', accent: '#6b7280' },
} as const;

export const VENDOR_LIST: readonly VendorDescriptor[] = VENDOR_IDS.map((id) => VENDORS[id]);

/* -------------------------------------------------------------------------- */
/*                                   Sources                                   */
/* -------------------------------------------------------------------------- */

/**
 * Which API a model is currently called through.
 *
 * `native` means the vendor's own API — OpenAI's for GPT, Anthropic's for Claude.
 * `openrouter` means the gateway. A model can be switched between the two at any
 * time from the admin models page: same weights, different endpoint, different
 * price, different latency. That switch is the entire reason the runner keys on
 * `(provider, modelId)` rather than on a model name.
 *
 * Not every model has both. A Tencent or Poolside model has no native adapter
 * here, so `openrouter` is its only source; switching it is not offered.
 */
export const MODEL_SOURCES = ['native', 'openrouter'] as const;
export const modelSourceSchema = z.enum(MODEL_SOURCES);
export type ModelSource = z.infer<typeof modelSourceSchema>;

/**
 * Per-source pricing, USD per million tokens.
 *
 * Prices are stored per source because they genuinely differ: a gateway takes a
 * margin, and a model reached two ways costs two amounts. Sharing one price
 * between sources would quietly misreport whichever one you are not using.
 */
export const modelPricingSchema = z.object({
  native: pricingSchema.optional(),
  openrouter: pricingSchema.optional(),
});
export type ModelPricing = z.infer<typeof modelPricingSchema>;

/* -------------------------------------------------------------------------- */
/*                                Model records                                */
/* -------------------------------------------------------------------------- */

/**
 * An admin-managed model. This is the database-backed replacement for the
 * hard-coded catalog: the catalog is now only the seed.
 */
export const modelRecordSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  vendor: vendorIdSchema,

  /** The vendor's own API. Null for models only reachable through a gateway. */
  nativeProvider: providerIdSchema.nullable(),
  /** Wire id at the native provider, e.g. `claude-opus-4-8`. */
  nativeModelId: z.string().min(1).nullable(),
  /** Wire id at OpenRouter, e.g. `anthropic/claude-opus-4-8`. */
  openrouterModelId: z.string().min(1).nullable(),

  source: modelSourceSchema,
  pricing: modelPricingSchema,

  contextWindow: z.number().int().positive(),
  maxOutputTokens: z.number().int().positive(),

  supportsStreaming: z.boolean(),
  reasoning: z.boolean(),
  /** False for models that answer `temperature` with an HTTP 400. */
  supportsSamplingParams: z.boolean(),

  /** Disabled models stay in the table but cannot be added to a run. */
  enabled: z.boolean(),
  releasedAt: z.date().nullable(),
  notes: z.string().max(500).nullable(),
});
export type ModelRecord = z.infer<typeof modelRecordSchema>;

/**
 * A model must be reachable through the source it is set to, and priced for it.
 * Both halves are checked here rather than at the call site, so an unreachable
 * model can never be written to the database in the first place.
 */
const withSourceInvariants = <T extends z.ZodTypeAny>(schema: T) =>
  schema.superRefine((model: ModelRecordInput, ctx: z.RefinementCtx) => {
    if (model.nativeProvider === 'openrouter') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nativeProvider'],
        message: 'OpenRouter is a gateway, not a native provider. Set the OpenRouter model id instead.',
      });
    }

    if (model.source === 'native') {
      if (!model.nativeProvider || !model.nativeModelId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['source'],
          message: 'This model has no native API configured, so it cannot use the native source.',
        });
      }
      if (!model.pricing.native) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pricing', 'native'],
          message: 'Native pricing is required when the source is the native API.',
        });
      }
    }

    if (model.source === 'openrouter') {
      if (!model.openrouterModelId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['openrouterModelId'],
          message: 'An OpenRouter model id is required when the source is OpenRouter.',
        });
      }
      if (!model.pricing.openrouter) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pricing', 'openrouter'],
          message: 'OpenRouter pricing is required when the source is OpenRouter.',
        });
      }
    }
  });

const modelInputShape = modelRecordSchema.omit({ id: true }).extend({
  enabled: z.boolean().default(true),
  releasedAt: z.date().nullable().default(null),
  notes: z.string().max(500).nullable().default(null),
  supportsStreaming: z.boolean().default(true),
  reasoning: z.boolean().default(false),
  supportsSamplingParams: z.boolean().default(true),
});

type ModelRecordInput = z.infer<typeof modelInputShape>;

export const createModelSchema = withSourceInvariants(modelInputShape);
export type CreateModelInput = z.input<typeof modelInputShape>;

export const updateModelSchema = withSourceInvariants(modelInputShape);

/** Changing only the source is the common case, and has its own narrow schema. */
export const setModelSourceSchema = z.object({
  modelId: z.string().min(1),
  source: modelSourceSchema,
});

/* -------------------------------------------------------------------------- */
/*                                  Resolution                                 */
/* -------------------------------------------------------------------------- */

/** The sources this model could be switched to, given what is configured on it. */
export function availableSources(model: Pick<ModelRecord, 'nativeProvider' | 'nativeModelId' | 'openrouterModelId'>): ModelSource[] {
  const sources: ModelSource[] = [];
  if (model.nativeProvider && model.nativeModelId) sources.push('native');
  if (model.openrouterModelId) sources.push('openrouter');
  return sources;
}

/**
 * The `(provider, modelId)` pair the runner will actually dispatch to.
 *
 * Returns null when the model's source is unreachable, which the schema forbids
 * on write but which an older row could still contain after a provider is
 * removed. Callers must treat null as "cannot run this model" rather than
 * falling back to the other source: silently running a model through a gateway
 * the operator did not choose would misattribute its cost and latency.
 */
export function effectiveTarget(model: ModelRecord): ModelTarget | null {
  if (model.source === 'native') {
    if (!model.nativeProvider || !model.nativeModelId) return null;
    return { provider: model.nativeProvider, modelId: model.nativeModelId, label: model.name };
  }
  if (!model.openrouterModelId) return null;
  return { provider: 'openrouter', modelId: model.openrouterModelId, label: model.name };
}

/** The provider whose API key this model currently spends. */
export function effectiveProvider(model: ModelRecord): ProviderId | null {
  return effectiveTarget(model)?.provider ?? null;
}

/**
 * Flattens a stored model into the descriptor shape the adapters and the cost
 * calculator understand, resolving pricing for the currently selected source.
 */
export function toDescriptor(model: ModelRecord): ModelDescriptor | null {
  const target = effectiveTarget(model);
  if (!target) return null;

  const pricing = model.source === 'native' ? model.pricing.native : model.pricing.openrouter;
  if (!pricing) return null;

  return {
    id: target.modelId,
    provider: target.provider,
    name: model.name,
    family: VENDORS[model.vendor].name,
    contextWindow: model.contextWindow,
    maxOutputTokens: model.maxOutputTokens,
    pricing,
    supportsStreaming: model.supportsStreaming,
    reasoning: model.reasoning,
    supportsSamplingParams: model.supportsSamplingParams,
  };
}
