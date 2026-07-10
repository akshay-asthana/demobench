import {
  PROVIDERS,
  ProviderNotConfiguredError,
  type ProviderId,
} from '@demobench/shared';
import { anthropicAdapter } from './adapters/anthropic';
import { googleAdapter } from './adapters/google';
import { openaiAdapter, openrouterAdapter, xaiAdapter } from './adapters/openai-compatible';
import type { ModelAdapter, ProviderCredentials } from './adapters/types';

/**
 * The complete provider → adapter mapping. Registering a new provider here is
 * the last step of adding one; nothing else switches on provider identity.
 */
const ADAPTERS: Readonly<Record<ProviderId, ModelAdapter>> = {
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  google: googleAdapter,
  openrouter: openrouterAdapter,
  xai: xaiAdapter,
};

export function getAdapter(provider: ProviderId): ModelAdapter {
  return ADAPTERS[provider];
}

/**
 * Resolves credentials for a provider.
 *
 * `lookup` is injected rather than reading `process.env` directly, because the
 * two apps source keys differently: the hosted app reads the server environment,
 * while the open-source app reads the local SQLite settings table. The adapter
 * layer must not know or care which.
 */
export type CredentialLookup = (provider: ProviderId) => ProviderCredentials | undefined;

export function requireCredentials(
  provider: ProviderId,
  lookup: CredentialLookup,
): ProviderCredentials {
  const credentials = lookup(provider);
  if (!credentials?.apiKey) {
    throw new ProviderNotConfiguredError(PROVIDERS[provider].name, PROVIDERS[provider].envVar);
  }
  return credentials;
}

/** Reads keys from the process environment. Used by the hosted app. */
export const envCredentialLookup: CredentialLookup = (provider) => {
  const apiKey = process.env[PROVIDERS[provider].envVar];
  return apiKey ? { apiKey } : undefined;
};

/** Which providers are usable right now, for gating the admin model picker. */
export function configuredProviders(lookup: CredentialLookup): ProviderId[] {
  return (Object.keys(ADAPTERS) as ProviderId[]).filter((provider) => Boolean(lookup(provider)?.apiKey));
}
