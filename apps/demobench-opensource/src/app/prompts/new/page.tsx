import type { Metadata } from 'next';
import { PromptForm } from '@/components/prompt-form';

export const metadata: Metadata = { title: 'New prompt' };

export default function NewPromptPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">New prompt</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        The artifact contract and the one-shot instruction are appended automatically.
      </p>

      <div className="mt-8">
        <PromptForm />
      </div>
    </div>
  );
}
