'use server';

import { revalidatePath } from 'next/cache';
import { createId, db, eq, getConcurrency, loadCredentials, prompts, results, runs } from '@demobench/database';
import {
  actionErr,
  actionOk,
  modelTargetSchema,
  notFound,
  type ActionResult,
  type ProviderId,
} from '@demobench/shared';
import type { CredentialLookup } from '@demobench/models';
import { executeRun } from '@demobench/runner';
import { z } from 'zod';

const runInputSchema = z.object({
  promptId: z.string().min(1),
  targets: z.array(modelTargetSchema).min(1).max(12),
});

/**
 * Runs a stored prompt against the selected models and persists the results.
 *
 * Credentials come from the local SQLite settings table rather than the
 * environment. `loadCredentials` reads them once, and the resulting lookup is
 * handed to the runner — which is why the adapters take a `CredentialLookup`
 * instead of reading `process.env` themselves.
 */
export async function runPrompt(input: unknown): Promise<ActionResult<{ runId: string }>> {
  try {
    const { promptId, targets } = runInputSchema.parse(input);

    const prompt = await db.query.prompts.findFirst({ where: eq(prompts.id, promptId) });
    if (!prompt) throw notFound('Prompt');

    const [credentials, concurrency] = await Promise.all([loadCredentials(), getConcurrency()]);
    const lookup: CredentialLookup = (provider: ProviderId) => credentials.get(provider);

    const runId = createId();
    await db.insert(runs).values({
      id: runId,
      promptId,
      status: 'running',
      composedPrompt: '',
      generationParams: prompt.generationParams,
      startedAt: new Date(),
    });

    const outcome = await executeRun({
      prompt: prompt.prompt,
      targets,
      params: prompt.generationParams,
      credentials: lookup,
      concurrency,
    });

    await db
      .update(runs)
      .set({
        status: outcome.status,
        composedPrompt: outcome.composedPrompt,
        completedAt: outcome.completedAt,
      })
      .where(eq(runs.id, runId));

    await db.insert(results).values(
      outcome.outcomes.map((result) => ({
        id: createId(),
        runId,
        provider: result.target.provider,
        modelId: result.target.modelId,
        modelVersion: result.modelVersion,
        status: result.status,
        completion: result.completion,
        html: result.html,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        cachedPromptTokens: result.usage.cachedPromptTokens,
        reasoningTokens: result.usage.reasoningTokens,
        inputCost: result.cost.inputCost,
        outputCost: result.cost.outputCost,
        totalCost: result.cost.totalCost,
        priced: result.cost.priced,
        latencyMs: result.latencyMs,
        timeToFirstTokenMs: result.timeToFirstTokenMs,
        samplingParamsOmitted: result.samplingParamsOmitted,
        errorMessage: result.errorMessage,
        startedAt: result.startedAt,
        completedAt: result.completedAt,
      })),
    );

    revalidatePath('/');
    revalidatePath(`/prompts/${promptId}`);
    revalidatePath(`/runs/${runId}`);

    return actionOk({ runId });
  } catch (error) {
    return actionErr(error);
  }
}
