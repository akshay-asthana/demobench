'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { KeyRound, Play } from 'lucide-react';
import { toast } from 'sonner';
import { PROVIDER_LIST, targetKey, type ModelTarget, type ProviderId } from '@demobench/shared';
import { catalogByProvider } from '@demobench/models';
import { Badge, Button } from '@demobench/ui';
import { cn, formatCompact } from '@demobench/utils';

import { runPrompt } from '@/lib/actions/run';

/**
 * Model selection and run trigger.
 *
 * Targets are `(provider, modelId)` pairs, so the same underlying model reached
 * through two providers is two selectable rows. Providers without a key are
 * disabled rather than hidden, with a link to Settings.
 *
 * The run is a server action rather than an SSE stream: on a single-user local
 * app the whole point is to walk away and come back, and a dropped browser tab
 * must not lose a run that has already cost money. The results are written to
 * SQLite as they complete, and the comparison page reads them from there.
 */
export function RunPromptForm({
  promptId,
  configuredProviders,
}: {
  promptId: string;
  configuredProviders: ProviderId[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [targets, setTargets] = useState<ModelTarget[]>([]);

  const catalog = catalogByProvider();
  const selectedKeys = new Set(targets.map(targetKey));

  const toggle = (target: ModelTarget) => {
    const key = targetKey(target);
    setTargets((current) =>
      selectedKeys.has(key)
        ? current.filter((entry) => targetKey(entry) !== key)
        : current.length < 12
          ? [...current, target]
          : current,
    );
  };

  const start = () =>
    startTransition(async () => {
      toast.info(`Running ${targets.length} models. This can take a few minutes.`);

      const result = await runPrompt({ promptId, targets });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success('Run complete.');
      router.push(`/runs/${result.data.runId}`);
    });

  if (configuredProviders.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-warning/40 bg-warning/5 p-5">
        <p className="text-sm">
          <span className="font-semibold">No API keys configured.</span>{' '}
          <span className="text-muted-foreground">Add one to run this prompt.</span>
        </p>
        <Button asChild variant="outline">
          <Link href="/settings">
            <KeyRound aria-hidden="true" />
            Add keys
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Models</h2>
        <p className="tabular text-xs text-muted-foreground">{targets.length} of 12 selected</p>
      </div>

      {PROVIDER_LIST.map((provider) => {
        const isConfigured = configuredProviders.includes(provider.id);

        return (
          <fieldset key={provider.id} disabled={!isConfigured}>
            <legend className="mb-2 flex w-full items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-medium">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: provider.accent }}
                />
                {provider.name}
              </span>
              {!isConfigured && <Badge variant="secondary">no key</Badge>}
            </legend>

            <div className="grid gap-2 sm:grid-cols-2">
              {catalog[provider.id].map((model) => {
                const target: ModelTarget = { provider: provider.id, modelId: model.id };
                const isSelected = selectedKeys.has(targetKey(target));

                return (
                  <label
                    key={model.id}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                      isSelected ? 'border-primary/50 bg-primary/5' : 'border-border hover:bg-secondary/50',
                      !isConfigured && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={!isConfigured}
                      onChange={() => toggle(target)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{model.name}</div>
                      <div className="tabular truncate text-[11px] text-muted-foreground">
                        ${model.pricing.input}/${model.pricing.output} per M ·{' '}
                        {formatCompact(model.maxOutputTokens)} out
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <div className="flex justify-end pt-2">
        <Button size="lg" onClick={start} loading={pending} disabled={targets.length === 0}>
          <Play aria-hidden="true" />
          Run {targets.length > 0 && `(${targets.length})`}
        </Button>
      </div>
    </div>
  );
}
