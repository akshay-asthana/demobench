'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@demobench/ui';

import { exportPack, importPack } from '@/lib/actions/packs';

/**
 * Import and export benchmark packs.
 *
 * Export builds the JSON on the server (where the prompts live) and downloads it
 * from a Blob on the client. Import reads the file in the browser and posts its
 * text — the file itself never needs a multipart upload endpoint.
 */
export function PackControls({ promptCount }: { promptCount: number }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [importing, setImporting] = useState(false);

  const onExport = () =>
    startTransition(async () => {
      const result = await exportPack([], 'DemoBench pack');
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      const blob = new Blob([result.data.json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.data.filename;
      anchor.click();
      URL.revokeObjectURL(url);

      toast.success('Pack exported. Generated outputs are not included.');
    });

  const onImport = async (file: File) => {
    setImporting(true);
    try {
      const text = await file.text();
      const result = await importPack(text);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      const { imported, skipped } = result.data;
      toast.success(
        skipped > 0
          ? `Imported ${imported}. Skipped ${skipped} already present.`
          : `Imported ${imported} prompt${imported === 1 ? '' : 's'}.`,
      );
      router.refresh();
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onImport(file);
        }}
      />

      <Button
        variant="outline"
        size="sm"
        loading={importing}
        onClick={() => fileRef.current?.click()}
      >
        <Upload aria-hidden="true" />
        Import pack
      </Button>

      <Button
        variant="outline"
        size="sm"
        loading={pending}
        disabled={promptCount === 0}
        onClick={onExport}
      >
        <Download aria-hidden="true" />
        Export pack
      </Button>
    </div>
  );
}
