'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { CATEGORY_LIST } from '@demobench/shared';
import { Button, Input } from '@demobench/ui';

/**
 * Filters write to the URL rather than to local state, so a filtered view is
 * shareable, survives a refresh, and the server does the narrowing.
 */
export function PromptFilters({ folders }: { folders: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const setParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.replace(`/prompts?${params.toString()}`, { scroll: false });
  };

  const hasFilters = ['q', 'category', 'folder'].some((key) => searchParams.get(key));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[14rem] flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          defaultValue={searchParams.get('q') ?? ''}
          onChange={(event) => setParam('q', event.target.value)}
          placeholder="Search prompts…"
          aria-label="Search prompts"
          className="pl-9"
        />
      </div>

      <select
        value={searchParams.get('category') ?? ''}
        onChange={(event) => setParam('category', event.target.value)}
        aria-label="Filter by category"
        className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
      >
        <option value="">All categories</option>
        {CATEGORY_LIST.map((category) => (
          <option key={category.slug} value={category.slug}>
            {category.label}
          </option>
        ))}
      </select>

      {folders.length > 0 && (
        <select
          value={searchParams.get('folder') ?? ''}
          onChange={(event) => setParam('folder', event.target.value)}
          aria-label="Filter by folder"
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="">All folders</option>
          {folders.map((folder) => (
            <option key={folder} value={folder}>
              {folder}
            </option>
          ))}
        </select>
      )}

      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={() => router.replace('/prompts')}>
          <X aria-hidden="true" />
          Clear
        </Button>
      )}
    </div>
  );
}
