'use server';

import { revalidatePath } from 'next/cache';
import {
  SETTING_KEYS,
  db,
  setApiKey,
  setBaseUrl,
  writeSetting,
} from '@demobench/database';
import {
  actionErr,
  actionOk,
  providerIdSchema,
  type ActionResult,
} from '@demobench/shared';
import { z } from 'zod';

/**
 * Settings mutations.
 *
 * These are the only functions in the app that touch an API key, and they only
 * ever write. Nothing reads a key back to the client — `getProviderStatus`
 * returns a four-character hint and a boolean, and that is all the UI needs.
 */

const apiKeySchema = z.object({
  provider: providerIdSchema,
  apiKey: z.string().max(400),
  baseUrl: z.string().url().max(500).or(z.literal('')).optional(),
});

export async function saveProviderCredentials(input: unknown): Promise<ActionResult<null>> {
  try {
    const { provider, apiKey, baseUrl } = apiKeySchema.parse(input);

    await setApiKey(provider, apiKey);
    if (baseUrl !== undefined) await setBaseUrl(provider, baseUrl);

    revalidatePath('/settings');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

export async function saveConcurrency(value: unknown): Promise<ActionResult<null>> {
  try {
    const concurrency = z.number().int().min(1).max(12).parse(value);
    await writeSetting(SETTING_KEYS.concurrency, String(concurrency));

    revalidatePath('/settings');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

export async function saveDefaultModels(targets: unknown): Promise<ActionResult<null>> {
  try {
    const keys = z.array(z.string()).max(12).parse(targets);
    await writeSetting(SETTING_KEYS.defaultModels, JSON.stringify(keys));

    revalidatePath('/settings');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}

/**
 * Deletes every prompt, run, and result. Settings and API keys survive.
 *
 * Offered because a benchmark database fills with megabytes of generated HTML
 * quickly, and the alternative — telling people to delete the file — loses their
 * keys with it.
 */
export async function resetBenchmarkData(): Promise<ActionResult<null>> {
  try {
    // `prompts` cascades to runs and results; foreign keys are enabled in the client.
    await db.run(`DELETE FROM prompts`);

    revalidatePath('/');
    revalidatePath('/prompts');
    return actionOk(null);
  } catch (error) {
    return actionErr(error);
  }
}
