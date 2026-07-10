import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Play } from 'lucide-react';
import { db, desc, eq, prompts, runs } from '@demobench/database';
import {
  categorySchema,
  difficultySchema,
  tagSchema,
  type Tag,
} from '@demobench/shared';
import { Badge, Button } from '@demobench/ui';
import { formatRelativeTime, toISO } from '@demobench/utils';

import { PromptForm } from '@/components/prompt-form';

export const dynamic = 'force-dynamic';

export default async function PromptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const prompt = await db.query.prompts.findFirst({ where: eq(prompts.id, id) });
  if (!prompt) notFound();

  const history = await db
    .select({ id: runs.id, status: runs.status, createdAt: runs.createdAt })
    .from(runs)
    .where(eq(runs.promptId, id))
    .orderBy(desc(runs.createdAt))
    .limit(10);

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{prompt.title}</h1>
        <Button asChild>
          <Link href={`/prompts/${id}/run`}>
            <Play aria-hidden="true" />
            Run
          </Link>
        </Button>
      </header>

      {history.length > 0 && (
        <section className="mt-8" aria-label="Run history">
          <h2 className="mb-3 text-sm font-semibold">Previous runs</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {history.map((run) => (
              <li key={run.id} className="flex items-center justify-between px-4 py-2.5">
                <Link href={`/runs/${run.id}`} className="text-sm hover:text-primary">
                  <time dateTime={toISO(run.createdAt)}>{formatRelativeTime(run.createdAt)}</time>
                </Link>
                <Badge variant={run.status === 'succeeded' ? 'success' : 'secondary'}>
                  {run.status}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="mb-4 text-sm font-semibold">Edit</h2>
        <PromptForm
          initial={{
            id: prompt.id,
            title: prompt.title,
            prompt: prompt.prompt,
            description: prompt.description ?? '',
            category: categorySchema.parse(prompt.category),
            difficulty: difficultySchema.parse(prompt.difficulty),
            tags: prompt.tags.filter((tag): tag is Tag => tagSchema.safeParse(tag).success),
          }}
        />
      </section>
    </div>
  );
}
