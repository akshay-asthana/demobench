'use server';

import { revalidatePath } from 'next/cache';
import { createId, db, desc, eq, prompts, runs } from '@demobench/database';
import {
  DEFAULT_GENERATION_PARAMS,
  actionErr,
  actionOk,
  createBenchmarkSchema,
  notFound,
  type ActionResult,
} from '@demobench/shared';

/* -------------------------------------------------------------------------- */
/*                                   Prompts                                   */
/* -------------------------------------------------------------------------- */

export async function createPrompt(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const data = createBenchmarkSchema.parse(input);
    const id = createId();

    await db.insert(prompts).values({
      id,
      title: data.title,
      prompt: data.prompt,
      description: data.description ?? null,
      category: data.category,
      difficulty: data.difficulty,
      tags: data.tags,
      generationParams: data.generationParams ?? DEFAULT_GENERATION_PARAMS,
    });

    revalidatePath('/prompts');
    return actionOk({ id });
  } catch (error) {
    return actionErr(error);
  }
}

export async function updatePrompt(id: string, input: unknown): Promise<ActionResult<null>> {
  try {
    const data = createBenchmarkSchema.parse(input);

    const updated = await db
      .update(prompts)
      .set({
        title: data.title,
        prompt: data.prompt,
        description: data.description ?? null,
        category: data.category,
        difficulty: data.difficulty,
        tags: data.tags,
        generationParams: data.generationParams ?? DEFAULT_GENERATION_PARAMS,
        updatedAt: new Date(),
      })
      .where(eq(prompts.id, id))
      .returning({ id: prompts.id });

    if (updated.length === 0) throw notFound('Prompt');

    revalidatePath('/prompts');
    revalidatePath(`/prompts/${id}`);
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

/**
 * Duplicates a prompt but never its runs.
 *
 * A duplicate is a fresh question, not a copy of someone's answers. Carrying the
 * runs across would attach results to a prompt that never produced them.
 */
export async function duplicatePrompt(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const source = await db.query.prompts.findFirst({ where: eq(prompts.id, id) });
    if (!source) throw notFound('Prompt');

    const newId = createId();
    await db.insert(prompts).values({
      id: newId,
      title: `${source.title} (copy)`,
      prompt: source.prompt,
      description: source.description,
      category: source.category,
      difficulty: source.difficulty,
      tags: source.tags,
      folder: source.folder,
      generationParams: source.generationParams,
    });

    revalidatePath('/prompts');
    return actionOk({ id: newId });
  } catch (error) {
    return actionErr(error);
  }
}

/** Deletes a prompt and, by cascade, its runs, results, and stored artifacts. */
export async function deletePrompt(id: string): Promise<ActionResult<null>> {
  try {
    const deleted = await db.delete(prompts).where(eq(prompts.id, id)).returning({ id: prompts.id });
    if (deleted.length === 0) throw notFound('Prompt');

    revalidatePath('/prompts');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

export async function movePromptToFolder(id: string, folder: string | null): Promise<ActionResult<null>> {
  try {
    await db
      .update(prompts)
      .set({ folder: folder?.trim() || null, updatedAt: new Date() })
      .where(eq(prompts.id, id));

    revalidatePath('/prompts');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

/* -------------------------------------------------------------------------- */
/*                                     Runs                                    */
/* -------------------------------------------------------------------------- */

export async function deleteRun(runId: string): Promise<ActionResult<null>> {
  try {
    const deleted = await db.delete(runs).where(eq(runs.id, runId)).returning({ id: runs.id });
    if (deleted.length === 0) throw notFound('Run');

    revalidatePath('/runs');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

/** The most recent runs, for the dashboard and the history list. */
export async function listRecentRuns(limit = 20) {
  return db
    .select({
      id: runs.id,
      promptId: runs.promptId,
      promptTitle: prompts.title,
      status: runs.status,
      createdAt: runs.createdAt,
      completedAt: runs.completedAt,
    })
    .from(runs)
    .innerJoin(prompts, eq(runs.promptId, prompts.id))
    .orderBy(desc(runs.createdAt))
    .limit(limit);
}
