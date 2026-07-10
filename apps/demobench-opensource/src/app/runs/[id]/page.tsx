import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, XCircle } from 'lucide-react';
import { asc, db, eq, prompts, results, runs } from '@demobench/database';
import { findModel } from '@demobench/models';
import { providerIdSchema } from '@demobench/shared';
import { ArtifactFrame } from '@demobench/renderer';
import {
  Badge,
  CodeBlock,
  ErrorBoundary,
  ProviderBadge,
  StatRow,
  StatTile,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@demobench/ui';
import { formatCost, formatDateTime, formatLatency, formatTokens } from '@demobench/utils';

export const dynamic = 'force-dynamic';

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const run = await db.query.runs.findFirst({ where: eq(runs.id, id) });
  if (!run) notFound();

  const [prompt, resultRows] = await Promise.all([
    db.query.prompts.findFirst({ where: eq(prompts.id, run.promptId) }),
    db.select().from(results).where(eq(results.runId, id)).orderBy(asc(results.provider)),
  ]);

  const succeeded = resultRows.filter((result) => result.status === 'succeeded');
  const failed = resultRows.filter((result) => result.status !== 'succeeded');

  const totalCost = resultRows.reduce((sum, result) => sum + result.totalCost, 0);

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <Link
        href="/runs"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to runs
      </Link>

      <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{prompt?.title ?? 'Run'}</h1>
          <p className="tabular mt-1 text-sm text-muted-foreground">
            {formatDateTime(run.createdAt)} · {succeeded.length}/{resultRows.length} succeeded ·{' '}
            {formatCost(totalCost)}
          </p>
        </div>

        <Badge variant={run.status === 'succeeded' ? 'success' : 'secondary'}>{run.status}</Badge>
      </header>

      {failed.length > 0 && (
        <section className="mt-6 space-y-2" aria-label="Failures">
          {failed.map((result) => (
            <div
              key={result.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm"
            >
              <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
              <span className="font-mono text-xs">{result.modelId}</span>
              <span className="text-xs text-muted-foreground">{result.errorMessage}</span>
            </div>
          ))}
        </section>
      )}

      <section className="mt-8" aria-label="Results">
        {succeeded.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            No model produced a valid artifact in this run.
          </p>
        ) : (
          <div className="grid gap-6 xl:grid-cols-2">
            {succeeded.map((result) => {
              const provider = providerIdSchema.parse(result.provider);
              const descriptor = findModel({ provider, modelId: result.modelId });
              const displayName = descriptor?.name ?? result.modelId;

              return (
                <article
                  key={result.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
                >
                  <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <h2 className="truncate text-sm font-semibold">{displayName}</h2>
                    <ProviderBadge provider={provider} />
                  </header>

                  <Tabs defaultValue="preview" className="flex-1">
                    <div className="px-4">
                      <TabsList>
                        <TabsTrigger value="preview">Preview</TabsTrigger>
                        <TabsTrigger value="code">Code</TabsTrigger>
                      </TabsList>
                    </div>

                    <TabsContent value="preview" className="mt-0 px-4 pb-4">
                      <div className="aspect-[4/3] overflow-hidden rounded-lg border border-border bg-[hsl(var(--artifact-surface))]">
                        {result.html ? (
                          <ErrorBoundary>
                            <ArtifactFrame
                              html={result.html}
                              title={`${displayName} artifact`}
                              lazy
                              className="h-full w-full"
                            />
                          </ErrorBoundary>
                        ) : null}
                      </div>
                    </TabsContent>

                    <TabsContent value="code" className="mt-0 px-4 pb-4">
                      {result.html && (
                        <CodeBlock
                          code={result.html}
                          filename={`${result.modelId.replace(/\//g, '-')}.html`}
                          maxHeight="20rem"
                        />
                      )}
                    </TabsContent>
                  </Tabs>

                  <div className="border-t border-border p-4">
                    <StatRow>
                      <StatTile label="Tokens" value={formatTokens(result.totalTokens)} />
                      <StatTile label="Latency" value={formatLatency(result.latencyMs)} />
                      <StatTile label="First token" value={formatLatency(result.timeToFirstTokenMs)} />
                      <StatTile
                        label="Cost"
                        value={result.priced ? formatCost(result.totalCost) : '—'}
                      />
                    </StatRow>

                    {result.samplingParamsOmitted && (
                      <p className="mt-3 text-[11px] text-muted-foreground">
                        This model rejects sampling parameters; temperature was not sent.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
