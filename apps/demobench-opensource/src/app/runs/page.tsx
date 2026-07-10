import Link from 'next/link';
import { History } from 'lucide-react';
import { Badge, EmptyState } from '@demobench/ui';
import { formatRelativeTime, toISO } from '@demobench/utils';

import { listRecentRuns } from '@/lib/actions/prompts';

export const dynamic = 'force-dynamic';

export default async function RunsPage() {
  const recentRuns = await listRecentRuns(100);

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Runs</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Every run is kept, so you can revisit and compare results later.
      </p>

      <div className="mt-8">
        {recentRuns.length === 0 ? (
          <EmptyState
            icon={History}
            title="No runs yet"
            description="Run a prompt and its results will be saved here permanently."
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
                  <time dateTime={toISO(run.createdAt)} className="text-xs text-muted-foreground">
                    {formatRelativeTime(run.createdAt)}
                  </time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
