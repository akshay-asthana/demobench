import { z } from 'zod';

/**
 * Every provider DemoBench can talk to.
 *
 * `openrouter` is a gateway rather than a first-party lab: it is how DeepSeek,
 * Qwen, Llama and friends reach the runner. It also means the *same* underlying
 * model can be reached through two different providers (e.g. Claude via
 * `anthropic` directly and via `openrouter`), which is a first-class scenario —
 * see `ModelTarget` in ./models.ts.
 */
export const PROVIDER_IDS = ['openai', 'anthropic', 'google', 'openrouter', 'xai'] as const;

export const providerIdSchema = z.enum(PROVIDER_IDS);
export type ProviderId = z.infer<typeof providerIdSchema>;

export interface ProviderDescriptor {
  readonly id: ProviderId;
  readonly name: string;
  /** Short marketing-free description shown in Settings / the admin runner. */
  readonly description: string;
  /** The env var the hosted app reads this provider's key from. */
  readonly envVar: string;
  /** Where a user goes to mint a key. */
  readonly consoleUrl: string;
  /** Default base URL; overridable per-provider for proxies and gateways. */
  readonly baseUrl: string;
  /** Whether the adapter implements token-level streaming. */
  readonly supportsStreaming: boolean;
  /** Brand hex, used for chips and chart series. */
  readonly accent: string;
}

export const PROVIDERS: Readonly<Record<ProviderId, ProviderDescriptor>> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT family, accessed directly through the OpenAI API.',
    envVar: 'OPENAI_API_KEY',
    consoleUrl: 'https://platform.openai.com/api-keys',
    baseUrl: 'https://api.openai.com/v1',
    supportsStreaming: true,
    accent: '#10a37f',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude family, accessed directly through the Anthropic API.',
    envVar: 'ANTHROPIC_API_KEY',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    baseUrl: 'https://api.anthropic.com/v1',
    supportsStreaming: true,
    accent: '#d97757',
  },
  google: {
    id: 'google',
    name: 'Google Gemini',
    description: 'Gemini family, accessed through the Generative Language API.',
    envVar: 'GOOGLE_GENERATIVE_AI_API_KEY',
    consoleUrl: 'https://aistudio.google.com/app/apikey',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    supportsStreaming: true,
    accent: '#4285f4',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    description: 'Gateway to hundreds of models, including DeepSeek, Qwen and Llama.',
    envVar: 'OPENROUTER_API_KEY',
    consoleUrl: 'https://openrouter.ai/keys',
    baseUrl: 'https://openrouter.ai/api/v1',
    supportsStreaming: true,
    accent: '#8b5cf6',
  },
  xai: {
    id: 'xai',
    name: 'xAI',
    description: 'Grok family, accessed through the xAI API.',
    envVar: 'XAI_API_KEY',
    consoleUrl: 'https://console.x.ai',
    baseUrl: 'https://api.x.ai/v1',
    supportsStreaming: true,
    accent: '#e5e7eb',
  },
} as const;

export const PROVIDER_LIST: readonly ProviderDescriptor[] = PROVIDER_IDS.map((id) => PROVIDERS[id]);

export function getProvider(id: ProviderId): ProviderDescriptor {
  return PROVIDERS[id];
}

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value);
}
