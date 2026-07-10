'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Copy, Folder, Play, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@demobench/ui';
import { formatRelativeTime, toISO } from '@demobench/utils';

import { deletePrompt, duplicatePrompt } from '@/lib/actions/prompts';

export function PromptRow({
  id,
  title,
  prompt,
  category,
  difficulty,
  folder,
  updatedAt,
}: {
  id: string;
  title: string;
  prompt: string;
  category: string;
  difficulty: string;
  folder: string | null;
  updatedAt: Date;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <li className="flex flex-wrap items-center justify-between gap-4 px-4 py-4">
      <div className="min-w-0 flex-1">
        <Link href={`/prompts/${id}`} className="text-sm font-medium hover:text-primary">
          {title}
        </Link>

        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{prompt}</p>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary">{category}</Badge>
          <Badge variant="outline">{difficulty}</Badge>
          {folder && (
            <span className="inline-flex items-center gap-1">
              <Folder className="h-3 w-3" aria-hidden="true" />
              {folder}
            </span>
          )}
          <time dateTime={toISO(updatedAt)}>{formatRelativeTime(updatedAt)}</time>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button asChild size="sm">
          <Link href={`/prompts/${id}/run`}>
            <Play aria-hidden="true" />
            Run
          </Link>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          aria-label={`Duplicate ${title}`}
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await duplicatePrompt(id);
              if (result.ok) {
                toast.success('Prompt duplicated.');
                router.refresh();
              } else {
                toast.error(result.error);
              }
            })
          }
        >
          <Copy aria-hidden="true" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          aria-label={`Delete ${title}`}
          onClick={() => setConfirmOpen(true)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{title}”?</DialogTitle>
            <DialogDescription>
              This also deletes every run of this prompt and all generated artifacts. This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await deletePrompt(id);
                  if (result.ok) {
                    toast.success('Prompt deleted.');
                    setConfirmOpen(false);
                    router.refresh();
                  } else {
                    toast.error(result.error);
                  }
                })
              }
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
