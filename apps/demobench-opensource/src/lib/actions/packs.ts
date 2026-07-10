'use server';

import { revalidatePath } from 'next/cache';
import { createId, db, inArray, prompts } from '@demobench/database';
import {
  DEFAULT_GENERATION_PARAMS,
  actionErr,
  actionOk,
  buildPack,
  categorySchema,
  difficultySchema,
  parsePack,
  serializePack,
  tagSchema,
  type ActionResult,
  type BenchmarkPack,
  type PackBenchmark,
} from '@demobench/shared';
import { slugify } from '@demobench/utils';
import { eq } from 'drizzle-orm';

/**
 * Benchmark packs: portable prompt definitions, as JSON.
 *
 * Exports contain prompts and metadata and NEVER generated outputs. A pack is
 * meant to be re-run on the importer's own keys and models — shipping someone
 * else's HTML would let a pack carry numbers nobody can verify, and would turn a
 * few kilobytes of prompts into megabytes of artifacts.
 */

export async function exportPack(
  promptIds: string[],
  name: string,
): Promise<ActionResult<{ filename: string; json: string }>> {
  try {
    const rows =
      promptIds.length > 0
        ? await db.select().from(prompts).where(inArray(prompts.id, promptIds))
        : await db.select().from(prompts);

    if (rows.length === 0) {
      return actionErr(new Error('There are no prompts to export.'));
    }

    const benchmarks: PackBenchmark[] = rows.map((row) => ({
      title: row.title,
      slug: slugify(row.title),
      prompt: row.prompt,
      description: row.description,
      difficulty: difficultySchema.parse(row.difficulty),
      category: categorySchema.parse(row.category),
      tags: row.tags.filter((tag): tag is never => tagSchema.safeParse(tag).success),
      generationParams: row.generationParams,
    }));

    const pack = buildPack({ name: name.trim() || 'DemoBench pack', benchmarks });

    return actionOk({
      filename: `${slugify(pack.name) || 'demobench-pack'}.json`,
      json: serializePack(pack),
    });
  } catch (error) {
    return actionErr(error);
  }
}

export interface ImportSummary {
  imported: number;
  skipped: number;
}

/**
 * Imports a pack, skipping prompts whose title already exists.
 *
 * Skipping rather than overwriting: an import should never silently destroy a
 * prompt the operator has been iterating on. Re-importing a pack is therefore
 * safe to do twice.
 */
export async function importPack(json: string): Promise<ActionResult<ImportSummary>> {
  try {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(json);
    } catch {
      return actionErr(new Error('That file is not valid JSON.'));
    }

    const parsed = parsePack(parsedJson);
    if (!parsed.ok) {
      return actionErr(new Error(`Invalid benchmark pack:\n${parsed.issues.slice(0, 5).join('\n')}`));
    }

    const pack: BenchmarkPack = parsed.pack;
    let imported = 0;
    let skipped = 0;

    for (const benchmark of pack.benchmarks) {
      const existing = await db.query.prompts.findFirst({
        where: eq(prompts.title, benchmark.title),
        columns: { id: true },
      });

      if (existing) {
        skipped += 1;
        continue;
      }

      await db.insert(prompts).values({
        id: createId(),
        title: benchmark.title,
        prompt: benchmark.prompt,
        description: benchmark.description,
        category: benchmark.category,
        difficulty: benchmark.difficulty,
        tags: [...benchmark.tags],
        folder: pack.name,
        generationParams: benchmark.generationParams ?? DEFAULT_GENERATION_PARAMS,
      });

      imported += 1;
    }

    revalidatePath('/prompts');
    return actionOk({ imported, skipped });
  } catch (error) {
    return actionErr(error);
  }
}
