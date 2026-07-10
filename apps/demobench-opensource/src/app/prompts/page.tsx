import Link from 'next/link';
import { FileText, Plus } from 'lucide-react';
import { db, desc, prompts } from '@demobench/database';
import { isCategory, type Category } from '@demobench/shared';
import { Button, EmptyState } from '@demobench/ui';

import { PackControls } from '@/components/pack-controls';
import { PromptFilters } from '@/components/prompt-filters';
import { PromptRow } from '@/components/prompt-row';

export const dynamic = 'force-dynamic';

export default async function PromptsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; folder?: string }>;
}) {
  const { q, category, folder } = await searchParams;

  // The prompt library is small (hundreds at most) and lives on the same
  // machine, so filtering in memory is simpler and faster than five SQL
  // permutations. This would be wrong on the hosted app; here it is right.
  const all = await db.select().from(prompts).orderBy(desc(prompts.updatedAt));

  const search = q?.trim().toLowerCase();
  const validCategory: Category | undefined = category && isCategory(category) ? category : undefined;

  const filtered = all.filter((prompt) => {
    if (validCategory && prompt.category !== validCategory) return false;
    if (folder && prompt.folder !== folder) return false;
    if (search) {
      const haystack = `${prompt.title} ${prompt.prompt} ${prompt.description ?? ''}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  const folders = [...new Set(all.map((prompt) => prompt.folder).filter((f): f is string => Boolean(f)))];

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Prompts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="tabular">{all.length}</span> saved
            {filtered.length !== all.length && (
              <>
                {' · '}
                <span className="tabular">{filtered.length}</span> matching
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PackControls promptCount={all.length} />
          <Button asChild>
            <Link href="/prompts/new">
              <Plus aria-hidden="true" />
              New prompt
            </Link>
          </Button>
        </div>
      </header>

      <div className="mt-6">
        <PromptFilters folders={folders} />
      </div>

      <div className="mt-6">
        {all.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No prompts yet"
            description="Create a prompt, or import a benchmark pack to get started quickly."
            action={
              <Button asChild>
                <Link href="/prompts/new">Create a prompt</Link>
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Nothing matches those filters"
            description="Try a different search term, category, or folder."
            action={
              <Button asChild variant="outline">
                <Link href="/prompts">Clear filters</Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {filtered.map((prompt) => (
              <PromptRow
                key={prompt.id}
                id={prompt.id}
                title={prompt.title}
                prompt={prompt.prompt}
                category={prompt.category}
                difficulty={prompt.difficulty}
                folder={prompt.folder}
                updatedAt={prompt.updatedAt}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
