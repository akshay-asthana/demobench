'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@demobench/ui';

import { resetBenchmarkData } from '@/lib/actions/settings';

export function DangerZone() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <div>
          <p className="text-sm font-medium">Delete all benchmark data</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Removes every prompt, run, and generated artifact. Your API keys are kept.
          </p>
        </div>

        <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
          Delete data
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all benchmark data?</DialogTitle>
            <DialogDescription>
              Every prompt, every run, and every generated artifact will be permanently removed. Your
              API keys and preferences are not affected. This cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await resetBenchmarkData();
                  if (result.ok) {
                    toast.success('All benchmark data deleted.');
                    setOpen(false);
                    router.push('/');
                  } else {
                    toast.error(result.error);
                  }
                })
              }
            >
              Delete everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
