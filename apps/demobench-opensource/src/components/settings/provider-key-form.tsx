'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { PROVIDERS, type ProviderId } from '@demobench/shared';
import { Badge, Button, Input } from '@demobench/ui';

import { saveProviderCredentials } from '@/lib/actions/settings';

interface ProviderStatus {
  provider: ProviderId;
  configured: boolean;
  keyHint: string | null;
  baseUrl: string | null;
}

/**
 * One provider's credential row.
 *
 * The input is `type="password"` and starts empty even when a key is stored —
 * there is no read path for a key, so there is nothing to prefill. Submitting an
 * empty value clears the key, which is the only way to remove one.
 */
export function ProviderKeyForm({ status }: { status: ProviderStatus }) {
  const router = useRouter();
  const descriptor = PROVIDERS[status.provider];
  const [pending, startTransition] = useTransition();
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(status.baseUrl ?? '');
  const [expanded, setExpanded] = useState(false);

  const save = () =>
    startTransition(async () => {
      const result = await saveProviderCredentials({
        provider: status.provider,
        apiKey,
        baseUrl: baseUrl.trim(),
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(apiKey.trim() ? `${descriptor.name} key saved.` : `${descriptor.name} key removed.`);
      setApiKey('');
      setExpanded(false);
      router.refresh();
    });

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: descriptor.accent }}
          />
          <span className="text-sm font-medium">{descriptor.name}</span>

          {status.configured ? (
            <Badge variant="success" className="font-mono">
              <Check className="h-3 w-3" aria-hidden="true" />
              {status.keyHint}
            </Badge>
          ) : (
            <Badge variant="secondary">not configured</Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <a
            href={descriptor.consoleUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            Get a key
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>

          <Button variant="outline" size="sm" onClick={() => setExpanded((open) => !open)}>
            {status.configured ? 'Replace' : 'Add key'}
          </Button>
        </div>
      </div>

      <p className="mt-2 text-xs text-muted-foreground">{descriptor.description}</p>

      {expanded && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <label className="block">
            <span className="text-xs font-medium">API key</span>
            <Input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={status.configured ? 'Enter a new key, or leave blank to remove' : 'sk-…'}
              autoComplete="off"
              className="mt-1.5 font-mono text-xs"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium">Base URL</span>
            <span className="ml-2 text-xs text-muted-foreground">Optional. For proxies.</span>
            <Input
              type="url"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder={descriptor.baseUrl}
              className="mt-1.5 font-mono text-xs"
            />
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setExpanded(false)}>
              Cancel
            </Button>
            <Button size="sm" loading={pending} onClick={save}>
              Save
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
