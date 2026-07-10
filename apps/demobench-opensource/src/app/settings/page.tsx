import type { Metadata } from 'next';
import { Database } from 'lucide-react';
import { getConcurrency, getProviderStatus, resolveDatabasePath } from '@demobench/database';
import { ThemeToggle } from '@demobench/ui';

import { ConcurrencySetting } from '@/components/settings/concurrency-setting';
import { DangerZone } from '@/components/settings/danger-zone';
import { ProviderKeyForm } from '@/components/settings/provider-key-form';

export const metadata: Metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [providerStatus, concurrency] = await Promise.all([getProviderStatus(), getConcurrency()]);
  const databasePath = resolveDatabasePath();

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      <section className="mt-8" aria-label="API keys">
        <h2 className="text-sm font-semibold">API keys</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Stored in your local SQLite database, never sent anywhere but the provider itself. Only the
          last four characters are ever displayed back to you.
        </p>

        <div className="mt-4 space-y-3">
          {providerStatus.map((status) => (
            <ProviderKeyForm key={status.provider} status={status} />
          ))}
        </div>
      </section>

      <section className="mt-10" aria-label="Run behaviour">
        <h2 className="text-sm font-semibold">Runs</h2>
        <div className="mt-4">
          <ConcurrencySetting initial={concurrency} />
        </div>
      </section>

      <section className="mt-10" aria-label="Appearance">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-card p-4">
          <div>
            <p className="text-sm font-medium">Theme</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Stored in your browser, not in the database.
            </p>
          </div>
          <ThemeToggle />
        </div>
      </section>

      <section className="mt-10" aria-label="Database">
        <h2 className="text-sm font-semibold">Database</h2>
        <div className="mt-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-medium">Location</p>
              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{databasePath}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Change this by setting <code className="font-mono">DATABASE_PATH</code> in your
                environment and restarting. Back it up by copying the file.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-10" aria-label="Danger zone">
        <h2 className="text-sm font-semibold text-destructive">Danger zone</h2>
        <div className="mt-4">
          <DangerZone />
        </div>
      </section>
    </div>
  );
}
