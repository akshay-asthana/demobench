'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import {
  CATEGORY_LIST,
  DEFAULT_GENERATION_PARAMS,
  DIFFICULTIES,
  DIFFICULTY_META,
  TAG_LIST,
  type Category,
  type Difficulty,
  type Tag,
} from '@demobench/shared';
import { Button, Input, Textarea } from '@demobench/ui';
import { cn } from '@demobench/utils';

import { createPrompt, updatePrompt } from '@/lib/actions/prompts';

export interface PromptFormValues {
  id?: string;
  title: string;
  prompt: string;
  description: string;
  category: Category;
  difficulty: Difficulty;
  tags: Tag[];
}

export function PromptForm({ initial }: { initial?: PromptFormValues }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [title, setTitle] = useState(initial?.title ?? '');
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'games');
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 'medium');
  const [tags, setTags] = useState<Tag[]>(initial?.tags ?? []);

  const isEdit = Boolean(initial?.id);
  const canSubmit = title.trim().length >= 3 && prompt.trim().length >= 10;

  const submit = () =>
    startTransition(async () => {
      const payload = {
        title: title.trim(),
        prompt: prompt.trim(),
        description: description.trim() || undefined,
        category,
        difficulty,
        tags,
        generationParams: DEFAULT_GENERATION_PARAMS,
      };

      const result = isEdit
        ? await updatePrompt(initial!.id!, payload)
        : await createPrompt(payload);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(isEdit ? 'Prompt saved.' : 'Prompt created.');
      router.push(isEdit ? `/prompts/${initial!.id}` : '/prompts');
    });

  return (
    <div className="space-y-5">
      <label className="block">
        <span className="text-xs font-medium">Title</span>
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Tetris Game"
          maxLength={140}
          className="mt-1.5"
        />
      </label>

      <label className="block">
        <span className="text-xs font-medium">Prompt</span>
        <span className="ml-2 text-xs text-muted-foreground">
          Sent verbatim to every model, once.
        </span>
        <Textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={8}
          maxLength={20_000}
          placeholder="Build a Tetris game with score, next piece preview and keyboard controls."
          className="mt-1.5 resize-y font-mono text-xs"
        />
      </label>

      <label className="block">
        <span className="text-xs font-medium">Description</span>
        <span className="ml-2 text-xs text-muted-foreground">Optional.</span>
        <Input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={2_000}
          className="mt-1.5"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-medium">Category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as Category)}
            className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            {CATEGORY_LIST.map((entry) => (
              <option key={entry.slug} value={entry.slug}>
                {entry.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-medium">Difficulty</span>
          <select
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value as Difficulty)}
            className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            {DIFFICULTIES.map((entry) => (
              <option key={entry} value={entry}>
                {DIFFICULTY_META[entry].label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="text-xs font-medium">Tags</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {TAG_LIST.map(({ slug, label }) => {
            const active = tags.includes(slug);
            return (
              <button
                key={slug}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setTags((current) =>
                    active
                      ? current.filter((tag) => tag !== slug)
                      : current.length < 8
                        ? [...current, slug]
                        : current,
                  )
                }
                className={cn(
                  'rounded-md border px-2 py-1 text-xs transition-colors',
                  active
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button onClick={submit} loading={pending} disabled={!canSubmit}>
          <Save aria-hidden="true" />
          {isEdit ? 'Save changes' : 'Create prompt'}
        </Button>
      </div>
    </div>
  );
}
