import { z } from 'zod';
import { categorySchema, difficultySchema, tagSchema } from './taxonomy';
import { generationParamsSchema, slugSchema } from './benchmark';

/**
 * A benchmark pack is a portable set of *prompts*, not results.
 *
 * Generated outputs are deliberately excluded: a pack is meant to be re-run on
 * the importer's own keys and models. Shipping outputs would let a pack ship
 * unverifiable numbers, and would balloon the file with megabytes of HTML.
 */
export const PACK_FORMAT_VERSION = 1 as const;

export const packBenchmarkSchema = z.object({
  title: z.string().min(3).max(140),
  slug: slugSchema,
  prompt: z.string().min(10).max(20_000),
  description: z.string().max(2_000).nullable().default(null),
  difficulty: difficultySchema,
  category: categorySchema,
  tags: z.array(tagSchema).max(8).default([]),
  generationParams: generationParamsSchema.optional(),
});
export type PackBenchmark = z.infer<typeof packBenchmarkSchema>;

export const benchmarkPackSchema = z.object({
  formatVersion: z.literal(PACK_FORMAT_VERSION),
  name: z.string().min(1).max(120),
  description: z.string().max(1_000).optional(),
  author: z.string().max(120).optional(),
  /** ISO-8601. Informational only; import never trusts it. */
  exportedAt: z.string().datetime().optional(),
  benchmarks: z.array(packBenchmarkSchema).min(1).max(500),
});
export type BenchmarkPack = z.infer<typeof benchmarkPackSchema>;

/**
 * Parses untrusted JSON into a pack. Returns a discriminated result rather than
 * throwing, because the import UI needs to show *which* entry is malformed.
 */
export function parsePack(json: unknown):
  | { ok: true; pack: BenchmarkPack }
  | { ok: false; issues: string[] } {
  const parsed = benchmarkPackSchema.safeParse(json);
  if (parsed.success) return { ok: true, pack: parsed.data };

  const issues = parsed.error.issues.map((issue) => {
    const path = issue.path.join('.');
    return path ? `${path}: ${issue.message}` : issue.message;
  });
  return { ok: false, issues };
}

export function buildPack(input: {
  name: string;
  description?: string;
  author?: string;
  benchmarks: readonly PackBenchmark[];
}): BenchmarkPack {
  return benchmarkPackSchema.parse({
    formatVersion: PACK_FORMAT_VERSION,
    name: input.name,
    description: input.description,
    author: input.author,
    exportedAt: new Date().toISOString(),
    benchmarks: input.benchmarks,
  });
}

export function serializePack(pack: BenchmarkPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}
