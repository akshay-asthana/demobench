'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@demobench/ui';

import { saveConcurrency } from '@/lib/actions/settings';

/**
 * How many models run simultaneously.
 *
 * Higher is faster but more likely to trip a provider's rate limit — and a
 * rate-limited model is a *failed* result in a one-shot benchmark, because it
 * will not be retried. Four is a safe default.
 */
export function ConcurrencySetting({ initial }: { initial: number }) {
  const [value, setValue] = useState(initial);
  const [pending, startTransition] = useTransition();

  const dirty = value !== initial;

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <label htmlFor="concurrency" className="text-sm font-medium">
            Concurrency
          </label>
          <p className="mt-0.5 max-w-md text-xs text-muted-foreground">
            Models run at once. A rate-limited model counts as a failure — it is never retried.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            id="concurrency"
            type="range"
            min={1}
            max={12}
            value={value}
            onChange={(event) => setValue(Number(event.target.value))}
            className="w-32 accent-[hsl(var(--primary))]"
          />
          <span className="tabular w-6 text-sm font-semibold">{value}</span>

          <Button
            size="sm"
            disabled={!dirty}
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await saveConcurrency(value);
                if (result.ok) toast.success('Concurrency saved.');
                else toast.error(result.error);
              })
            }
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
