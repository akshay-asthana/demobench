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

/**
 * Every model in a run receives exactly these parameters. Stored on the run so
 * a benchmark stays reproducible even if the defaults later change.
 */
export const generationParamsSchema = z.object({
  temperature: z.number().min(0).max(2).default(1),
  maxOutputTokens: z.number().int().positive().max(200_000).default(32_000),
  topP: z.number().min(0).max(1).optional(),
  seed: z.number().int().optional(),
});
export type GenerationParams = z.infer<typeof generationParamsSchema>;

export const DEFAULT_GENERATION_PARAMS: GenerationParams = {
  temperature: 1,
  maxOutputTokens: 32_000,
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

export const runBenchmarkSchema = z.object({
  benchmarkId: z.string().min(1),
  /**
   * Deduplicated on `provider:modelId`, so the same model from two different
   * providers is two valid entries, but the same model from the same provider
   * twice is not.
   */
  targets: z
    .array(modelTargetSchema)
    .min(1, 'Select at least one model.')
    .max(12, 'A single run is capped at 12 models.')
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
    }),
  generationParams: generationParamsSchema.optional(),
});
export type RunBenchmarkInput = z.infer<typeof runBenchmarkSchema>;
