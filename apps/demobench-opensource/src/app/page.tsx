import Link from 'next/link';
import { AlertTriangle, ArrowRight, KeyRound, Plus } from 'lucide-react';
import { count, db, getProviderStatus, prompts, results, runs, sql } from '@demobench/database';
import { PROVIDERS } from '@demobench/shared';
import { Badge, Button, EmptyState, StatTile } from '@demobench/ui';
import { formatCost, formatNumber, formatRelativeTime, toISO } from '@demobench/utils';

import { listRecentRuns } from '@/lib/actions/prompts';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [providerStatus, [promptCount], [runCount], [spend], recentRuns] = await Promise.all([
    getProviderStatus(),
    db.select({ total: count() }).from(prompts),
    db.select({ total: count() }).from(runs),
    db.select({ total: sql<number>`coalesce(sum(total_cost), 0)` }).from(results),
    listRecentRuns(8),
  ]);

  const configured = providerStatus.filter((status) => status.configured);
  const needsSetup = configured.length === 0;

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Everything runs on this machine. Your keys and results never leave it.
          </p>
        </div>

        <Button asChild>
          <Link href="/prompts/new">
            <Plus aria-hidden="true" />
            New prompt
          </Link>
        </Button>
      </header>

      {needsSetup && (
        <section
          role="alert"
          className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-warning/40 bg-warning/5 p-5"
        >
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold">No API keys configured</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Add at least one provider key to run a benchmark. Keys are stored in your local
                SQLite database.
              </p>
            </div>
          </div>

          <Button asChild variant="outline">
            <Link href="/settings">
              <KeyRound aria-hidden="true" />
              Add keys
            </Link>
          </Button>
        </section>
      )}

      <section
        aria-label="Summary"
        className="mt-8 grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-4"
      >
        <StatTile label="Prompts" value={formatNumber(promptCount?.total ?? 0)} />
        <StatTile label="Runs" value={formatNumber(runCount?.total ?? 0)} />
        <StatTile label="Total spend" value={formatCost(spend?.total ?? 0)} />
        <StatTile
          label="Providers"
          value={`${configured.length}/${providerStatus.length}`}
          emphasis={configured.length > 0}
        />
      </section>

      <section className="mt-10" aria-label="Providers">
        <h2 className="mb-3 text-sm font-semibold">Providers</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {providerStatus.map((status) => (
            <div
              key={status.provider}
              className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: PROVIDERS[status.provider].accent }}
                />
                <span className="text-sm font-medium">{PROVIDERS[status.provider].name}</span>
              </div>

              {status.configured ? (
                <Badge variant="success" className="font-mono">
                  {status.keyHint}
                </Badge>
              ) : (
                <Badge variant="secondary">not configured</Badge>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-label="Recent runs">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Recent runs</h2>
          <Link href="/runs" className="text-xs text-primary hover:underline">
            View all
          </Link>
        </div>

        {recentRuns.length === 0 ? (
          <EmptyState
            icon={ArrowRight}
            title="No runs yet"
            description="Create a prompt, pick some models, and run it."
            action={
              <Button asChild>
                <Link href="/prompts/new">Create a prompt</Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {recentRuns.map((run) => (
              <li key={run.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <Link href={`/runs/${run.id}`} className="min-w-0 text-sm font-medium hover:text-primary">
                  <span className="block truncate">{run.promptTitle}</span>
                </Link>

                <div className="flex shrink-0 items-center gap-3">
                  <Badge variant={run.status === 'succeeded' ? 'success' : 'secondary'}>
                    {run.status}
                  </Badge>
                  <time
                    dateTime={toISO(run.createdAt)}
                    className="text-xs text-muted-foreground"
                  >
                    {formatRelativeTime(run.createdAt)}
                  </time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
