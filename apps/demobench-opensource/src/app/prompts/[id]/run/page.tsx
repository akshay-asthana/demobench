import { notFound } from 'next/navigation';
import { db, eq, getProviderStatus, prompts } from '@demobench/database';

import { RunPromptForm } from '@/components/run-prompt-form';

export const dynamic = 'force-dynamic';

export default async function RunPromptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [prompt, providerStatus] = await Promise.all([
    db.query.prompts.findFirst({ where: eq(prompts.id, id) }),
    getProviderStatus(),
  ]);

  if (!prompt) notFound();

  // Only the *fact* of configuration crosses to the client. The keys stay here.
  const configured = providerStatus.filter((status) => status.configured).map((status) => status.provider);

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Run “{prompt.title}”</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every selected model receives this prompt once, with identical parameters.
        </p>
      </header>

      <section className="mt-6 rounded-xl border border-border bg-card p-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Prompt</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{prompt.prompt}</p>
      </section>

      <div className="mt-8">
        <RunPromptForm promptId={prompt.id} configuredProviders={configured} />
      </div>
    </div>
  );
}
