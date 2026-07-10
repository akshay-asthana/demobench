import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { PROVIDER_IDS, type ProviderId } from '@demobench/shared';
import { db } from './client';
import { settings } from './schema';

/**
 * Typed access to the settings table.
 *
 * Every function here is server-only. An API key must never be serialised into
 * a React Server Component's payload, so the client is only ever told *whether*
 * a provider is configured (`getProviderStatus`), never the key itself.
 */

const KEY_PREFIX = 'apiKey.';
const BASE_URL_PREFIX = 'baseUrl.';

export const SETTING_KEYS = {
  defaultModels: 'defaultModels',
  concurrency: 'concurrency',
  theme: 'theme',
} as const;

/* ------------------------------- Primitives ------------------------------- */

async function readMany(keys: string[]): Promise<Map<string, string>> {
  if (keys.length === 0) return new Map();
  const rows = await db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, keys));
  return new Map(rows.map((row) => [row.key, row.value]));
}

export async function readSetting(key: string): Promise<string | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
  return row?.value ?? null;
}

export async function writeSetting(key: string, value: string): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

export async function deleteSetting(key: string): Promise<void> {
  await db.delete(settings).where(eq(settings.key, key));
}

/* ------------------------------- API keys --------------------------------- */

export async function setApiKey(provider: ProviderId, apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  // An empty string is a removal, not a key. Storing it would make
  // `getProviderStatus` report the provider as configured and every run fail.
  if (trimmed) await writeSetting(`${KEY_PREFIX}${provider}`, trimmed);
  else await deleteSetting(`${KEY_PREFIX}${provider}`);
}

export async function setBaseUrl(provider: ProviderId, baseUrl: string): Promise<void> {
  const trimmed = baseUrl.trim();
  if (trimmed) await writeSetting(`${BASE_URL_PREFIX}${provider}`, trimmed);
  else await deleteSetting(`${BASE_URL_PREFIX}${provider}`);
}

export interface ProviderCredentialRecord {
  apiKey: string;
  baseUrl?: string;
}

/**
 * Loads every configured credential in one query, for building the
 * `CredentialLookup` the runner needs. Called once per run, never per model.
 */
export async function loadCredentials(): Promise<Map<ProviderId, ProviderCredentialRecord>> {
  const keys = PROVIDER_IDS.flatMap((provider) => [
    `${KEY_PREFIX}${provider}`,
    `${BASE_URL_PREFIX}${provider}`,
  ]);
  const values = await readMany(keys);

  const credentials = new Map<ProviderId, ProviderCredentialRecord>();
  for (const provider of PROVIDER_IDS) {
    const apiKey = values.get(`${KEY_PREFIX}${provider}`);
    if (!apiKey) continue;

    const baseUrl = values.get(`${BASE_URL_PREFIX}${provider}`);
    credentials.set(provider, baseUrl ? { apiKey, baseUrl } : { apiKey });
  }
  return credentials;
}

export interface ProviderStatus {
  provider: ProviderId;
  configured: boolean;
  /** Last four characters only. Enough to recognise a key, useless if leaked. */
  keyHint: string | null;
  baseUrl: string | null;
}

/** Safe to send to the client. Contains no secret. */
export async function getProviderStatus(): Promise<ProviderStatus[]> {
  const credentials = await loadCredentials();

  return PROVIDER_IDS.map((provider) => {
    const record = credentials.get(provider);
    return {
      provider,
      configured: Boolean(record),
      keyHint: record ? `…${record.apiKey.slice(-4)}` : null,
      baseUrl: record?.baseUrl ?? null,
    };
  });
}

/* ------------------------------ Preferences ------------------------------- */

const DEFAULT_CONCURRENCY = 4;

export async function getConcurrency(): Promise<number> {
  const raw = await readSetting(SETTING_KEYS.concurrency);
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (!Number.isFinite(parsed)) return DEFAULT_CONCURRENCY;
  return Math.min(Math.max(parsed, 1), 12);
}

export async function getDefaultModels(): Promise<string[]> {
  const raw = await readSetting(SETTING_KEYS.defaultModels);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}
