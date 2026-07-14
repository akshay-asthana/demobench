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
 * The rules of the benchmark, given to every model on every run — in the *system
 * prompt*, never appended to the user's text.
 *
 * The user prompt is now exactly what the operator typed and exactly what the
 * challenge page shows. Everything DemoBench itself has to say lives here, said
 * once. (It used to be said twice: a copy of the contract was appended to the
 * user message *and* an operator system prompt could repeat it, so models were
 * being told the same thing in two voices.)
 *
 * This is the whole premise: one shot, no retries, no follow-ups. It is a
 * constant rather than a setting because a benchmark whose models saw different
 * instructions is not a benchmark.
 */
export const ONE_SHOT_INSTRUCTION =
  'You are participating in DemoBench. This is a public benchmark. You have exactly one opportunity to produce the best possible result. There will be no follow-up prompts, retries, or corrections. Produce your highest-quality final answer.';

/**
 * The artifact contract. Kept separate from ONE_SHOT_INSTRUCTION so the two can
 * be reasoned about independently: one is about *effort*, this one is about
 * *format*.
 */
export const ARTIFACT_INSTRUCTION = [
  'Respond with a single, complete, self-contained HTML document.',
  'All CSS must be in <style> tags and all JavaScript in <script> tags within that document.',
  'Do not reference external files, stylesheets, or scripts, and do not use a build step, npm packages, or any server-side code.',
  'Assets must be inlined (data URIs or generated in code).',
  'Output only the HTML document. Do not wrap it in commentary.',
].join(' ');

/**
 * Escape belongs to the viewer, not to the artifact.
 *
 * Artifacts are shown in a fullscreen preview whose only exit is the Escape key.
 * A document that binds Escape to its own pause menu, modal or mode-exit takes
 * that key away and traps the reader in the preview — so the key is reserved,
 * and the model is told which one it may use instead.
 */
export const ESCAPE_KEY_INSTRUCTION =
  'Your document is displayed inside a fullscreen preview that the viewer exits by pressing Escape. Escape is therefore reserved: never bind it to anything in your document — not to pause, close a dialog, deselect, or leave a mode. Use another key (for example P to pause, or Backspace to go back) and say so in the on-screen instructions.';

/* -------------------------------------------------------------------------- */
/*                             Generation params                               */
/* -------------------------------------------------------------------------- */

/** The highest `maxOutputTokens` the console will accept, above every model's ceiling. */
export const MAX_OUTPUT_TOKENS_CEILING = 200_000;

/**
 * How hard a reasoning model is asked to think, when thinking is on.
 *
 * These are the levels the providers themselves expose. They are not a DemoBench
 * invention and are not interchangeable across vendors — Anthropic takes all
 * five, OpenAI takes three, and each adapter maps this value onto whatever its
 * provider actually accepts rather than pretending the ladders line up.
 */
export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export const effortSchema = z.enum(EFFORT_LEVELS);
export type Effort = z.infer<typeof effortSchema>;

export const EFFORT_LABELS: Readonly<Record<Effort, string>> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
};

/**
 * Every model in a run receives exactly these parameters. Stored on the run so
 * a challenge stays reproducible even if the defaults later change.
 *
 * **Sampling parameters are not sent.** `temperature`, `topP` and `seed` are
 * retained only so that runs recorded before this rule can still be read back;
 * no adapter forwards them. Each model answers on its own defaults, which is
 * both the fairest baseline and the only one that is stable: the frontier models
 * have been removing these parameters one by one (Opus 4.8/4.7, Sonnet 5 and
 * Fable 5 all return HTTP 400 if sent one), so "identical sampling params for
 * everyone" is a promise the API no longer lets anybody keep.
 *
 * `maxOutputTokens` is the exception and is sent to every model, because it is
 * required by the wire APIs and because it is the one parameter whose absence
 * silently corrupts a result — see `useModelMaximum` below.
 */
export const generationParamsSchema = z.object({
  /** @deprecated Retained for old runs. Never sent — see the note above. */
  temperature: z.number().min(0).max(2).default(1),
  maxOutputTokens: z.number().int().positive().max(MAX_OUTPUT_TOKENS_CEILING).default(64_000),
  /**
   * Let every model run to its own API ceiling instead of a shared number.
   *
   * **On by default**, and the default is the important part. The ceilings differ
   * by a factor of two or more (Claude 64k, GPT-5 128k), so a shared
   * `maxOutputTokens` high enough for the most generous model is a number the
   * others will never reach, while one low enough for all of them truncates the
   * models that had more to say.
   *
   * Truncation is the failure this exists to prevent: a model cut off at the cap
   * emits an unterminated HTML document, which fails extraction and is recorded
   * as "returned no valid HTML" — a verdict about the cap wearing the costume of
   * a verdict about the model. That is worse than merely wrong, because it is
   * also *expensive*: the tokens were generated and billed, and then thrown away
   * with a failure written next to the model's name.
   *
   * So the ceiling is the one parameter DemoBench allows to differ across a run,
   * and a shared cap is the opt-in. The choice is stored on the run, so a
   * published challenge always says which one it made.
   */
  useModelMaximum: z.boolean().default(true),

  /**
   * Whether reasoning models are asked to think before answering.
   *
   * Explicit, and stored on the run, because the providers do not agree on what
   * *omitting* the parameter means and the disagreement is invisible: leave
   * `thinking` unset and Opus 4.8 answers with thinking off while Sonnet 5
   * answers with adaptive thinking on. A run that did not choose therefore did
   * not run its models under the same conditions, and could not say which
   * conditions it ran them under either.
   *
   * Off by default. With thinking on, a model can spend a large share of its
   * output budget reasoning and be truncated mid-document — so raise the output
   * limit alongside it. Models with no reasoning mode ignore this entirely.
   */
  thinkingEnabled: z.boolean().default(false),

  /** How hard to think, when `thinkingEnabled`. Ignored otherwise. */
  effort: effortSchema.default('high'),

  /** @deprecated Retained for old runs. Never sent — see the note above. */
  topP: z.number().min(0).max(1).optional(),
  /** @deprecated Retained for old runs. Never sent — see the note above. */
  seed: z.number().int().optional(),
});
export type GenerationParams = z.infer<typeof generationParamsSchema>;

export const DEFAULT_GENERATION_PARAMS: GenerationParams = {
  temperature: 1,
  // The fallback if the operator turns the model maximum *off*. It is not what a
  // run gets by default — see `useModelMaximum`.
  maxOutputTokens: 64_000,
  useModelMaximum: true,
  thinkingEnabled: false,
  effort: 'high',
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

/**
 * The fields an admin may edit on a challenge that already has results.
 *
 * Narrow on purpose. The slug is not here — it is a public URL, and changing one
 * breaks every link to it. Neither are the generation params, which describe
 * what *was already sent* and are a record rather than a setting. What is left
 * is the prose: the name it goes by and the prompt as it is presented.
 */
export const updateBenchmarkDetailsSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(3, 'A title needs at least 3 characters.').max(140),
  prompt: z.string().min(10, 'A prompt needs at least 10 characters.').max(20_000),
  description: z.string().max(2_000).optional(),
});
export type UpdateBenchmarkDetailsInput = z.infer<typeof updateBenchmarkDetailsSchema>;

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
