import { z } from 'zod';
import { categorySchema, difficultySchema, tagSchema } from './taxonomy';
import { modelTargetSchema } from './models';

/* -------------------------------------------------------------------------- */
/*                             Benchmark lifecycle                             */
/* -------------------------------------------------------------------------- */

/**
 * A benchmark moves `draft -> published -> hidden` and can return to
 * `published`. Results are only ever visible to the public in `published`.
 * Running a benchmark never changes its status — an admin publishes explicitly.
 */
export const BENCHMARK_STATUSES = ['draft', 'published', 'hidden'] as const;
export const benchmarkStatusSchema = z.enum(BENCHMARK_STATUSES);
export type BenchmarkStatus = z.infer<typeof benchmarkStatusSchema>;

/**
 * Appended verbatim to every prompt, for every model, on every run.
 *
 * This is the whole premise of DemoBench: one shot, no retries, no follow-ups.
 * It is a constant rather than a setting because a benchmark whose models saw
 * different instructions is not a benchmark.
 */
export const ONE_SHOT_INSTRUCTION =
  'You are participating in DemoBench. This is a public benchmark. You have exactly one opportunity to produce the best possible result. There will be no follow-up prompts, retries, or corrections. Produce your highest-quality final answer.';

/**
 * The artifact contract handed to every model alongside the user prompt.
 * Kept separate from ONE_SHOT_INSTRUCTION so the two can be reasoned about
 * independently: one is about *effort*, this one is about *format*.
 */
export const ARTIFACT_INSTRUCTION = [
  'Respond with a single, complete, self-contained HTML document.',
  'All CSS must be in <style> tags and all JavaScript in <script> tags within that document.',
  'Do not reference external files, stylesheets, or scripts, and do not use a build step, npm packages, or any server-side code.',
  'Assets must be inlined (data URIs or generated in code).',
  'Output only the HTML document. Do not wrap it in commentary.',
].join(' ');

export function composePrompt(userPrompt: string): string {
  return `${userPrompt.trim()}\n\n${ARTIFACT_INSTRUCTION}\n\n${ONE_SHOT_INSTRUCTION}`;
}

/* -------------------------------------------------------------------------- */
/*                             Generation params                               */
/* -------------------------------------------------------------------------- */

/** The highest `maxOutputTokens` the console will accept, above every model's ceiling. */
export const MAX_OUTPUT_TOKENS_CEILING = 200_000;

/**
 * Every model in a run receives exactly these parameters. Stored on the run so
 * a benchmark stays reproducible even if the defaults later change.
 */
export const generationParamsSchema = z.object({
  temperature: z.number().min(0).max(2).default(1),
  maxOutputTokens: z.number().int().positive().max(MAX_OUTPUT_TOKENS_CEILING).default(32_000),
  /**
   * Let every model run to its own API ceiling instead of a shared number.
   *
   * This is the one parameter that is deliberately *not* identical across a run,
   * and it is opt-in for that reason. The ceilings differ by a factor of two or
   * more (Claude 64k, GPT-5 128k), so a shared `maxOutputTokens` high enough for
   * the most generous model is a number the others will never reach, while one
   * low enough for all of them truncates the models that had more to say.
   *
   * Truncation is the failure this exists to prevent: a model cut off at the cap
   * emits an unterminated HTML document, which fails extraction and is recorded
   * as "returned no valid HTML" — a verdict about the cap, not about the model.
   * Turning this on trades identical-params purity for answers that are actually
   * finished. The choice is stored on the run, so a published benchmark always
   * says which it made.
   */
  useModelMaximum: z.boolean().default(false),
  topP: z.number().min(0).max(1).optional(),
  seed: z.number().int().optional(),
});
export type GenerationParams = z.infer<typeof generationParamsSchema>;

export const DEFAULT_GENERATION_PARAMS: GenerationParams = {
  temperature: 1,
  maxOutputTokens: 32_000,
  useModelMaximum: false,
};

/* -------------------------------------------------------------------------- */
/*                                 Benchmark                                   */
/* -------------------------------------------------------------------------- */

export const slugSchema = z
  .string()
  .min(3)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase, alphanumeric, hyphen-separated.');

export const benchmarkSchema = z.object({
  id: z.string(),
  title: z.string().min(3).max(140),
  slug: slugSchema,
  prompt: z.string().min(10).max(20_000),
  description: z.string().max(2_000).nullable(),
  difficulty: difficultySchema,
  category: categorySchema,
  tags: z.array(tagSchema).max(8),
  status: benchmarkStatusSchema,
  featured: z.boolean(),
  generationParams: generationParamsSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
  publishedAt: z.date().nullable(),
});
export type Benchmark = z.infer<typeof benchmarkSchema>;

/* ------------------------------- Admin input ------------------------------ */

export const createBenchmarkSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters.').max(140),
  slug: slugSchema.optional(),
  prompt: z.string().min(10, 'A prompt needs at least 10 characters.').max(20_000),
  description: z.string().max(2_000).optional(),
  difficulty: difficultySchema.default('medium'),
  category: categorySchema,
  tags: z.array(tagSchema).max(8).default([]),
  generationParams: generationParamsSchema.default(DEFAULT_GENERATION_PARAMS),
});
export type CreateBenchmarkInput = z.infer<typeof createBenchmarkSchema>;

export const updateBenchmarkSchema = createBenchmarkSchema.partial().extend({
  id: z.string().min(1),
});
export type UpdateBenchmarkInput = z.infer<typeof updateBenchmarkSchema>;

/* ------------------------------ Runner input ------------------------------ */

/**
 * Deduplicated on `provider:modelId`, so the same model from two different
 * providers is two valid entries, but the same model from the same provider
 * twice is not.
 *
 * The cap exists because every target is one paid request dispatched in
 * parallel, not because the comparison grid cannot hold more.
 */
export const runTargetsSchema = z
  .array(modelTargetSchema)
  .min(1, 'Select at least one model.')
  .max(24, 'A single run is capped at 24 models.')
  .superRefine((targets, ctx) => {
    const seen = new Set<string>();
    for (const t of targets) {
      const key = `${t.provider}:${t.modelId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate target: ${key}. The same model from the same provider cannot be run twice in one run.`,
        });
      }
      seen.add(key);
    }
  });

/**
 * Starting a run needs a prompt and models — not a benchmark.
 *
 * A run is created the moment money is spent, and money is spent before anyone
 * has decided the results are worth keeping. So a run begins detached, and
 * `saveRunSchema` attaches it to a benchmark afterwards. Requiring a benchmark
 * up front would force the operator to name and categorise a comparison before
 * seeing whether any model produced anything worth naming.
 */
export const startRunSchema = z.object({
  prompt: z.string().min(10, 'A prompt needs at least 10 characters.').max(20_000),
  targets: runTargetsSchema,
  generationParams: generationParamsSchema.default(DEFAULT_GENERATION_PARAMS),
  /** Re-running an already-saved benchmark keeps the association. */
  benchmarkId: z.string().min(1).optional(),
});
export type StartRunInput = z.infer<typeof startRunSchema>;

/**
 * Saving is not publishing.
 *
 * Saving turns a scratch run into a named benchmark that only admins can see.
 * Publishing (`publishRun`) points the public at one saved run. Keeping them
 * apart is what lets an operator keep a run for reference, or compare two runs
 * of the same prompt, without either ever being world-readable.
 */
export const saveRunSchema = z.object({
  runId: z.string().min(1),
  title: z.string().min(3, 'Title must be at least 3 characters.').max(140),
  slug: slugSchema.optional(),
  description: z.string().max(2_000).optional(),
  difficulty: difficultySchema.default('medium'),
  category: categorySchema,
  tags: z.array(tagSchema).max(8).default([]),
});
export type SaveRunInput = z.infer<typeof saveRunSchema>;
