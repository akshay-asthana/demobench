'use client';

import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { cn, formatBytes } from '@demobench/utils';
import { Button } from './button';

/**
 * Read-only source viewer for the Code tab.
 *
 * Rendered as plain text inside a `<pre>`, never with `dangerouslySetInnerHTML`.
 * The content here is model-generated HTML — the entire point of the Code tab is
 * to show it as *source*, and syntax-highlighting it by injecting markup would
 * mean parsing untrusted input and writing it back into our own document. The
 * artifact only ever executes inside the sandboxed iframe.
 */
export function CodeBlock({
  code,
  filename = 'artifact.html',
  className,
  maxHeight = '32rem',
}: {
  code: string;
  filename?: string;
  className?: string;
  maxHeight?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied; the download button remains available.
    }
  };

  const download = () => {
    const blob = new Blob([code], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const byteLength = new TextEncoder().encode(code).length;

  return (
    <div className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono">{filename}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular">{formatBytes(byteLength)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular">{code.split('\n').length} lines</span>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={copy} aria-label="Copy source to clipboard">
            {copied ? <Check className="text-success" aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button variant="ghost" size="sm" onClick={download} aria-label={`Download ${filename}`}>
            <Download aria-hidden="true" />
            Export
          </Button>
        </div>
      </div>

      <pre
        className="scrollbar-thin overflow-auto p-4 text-xs leading-relaxed"
        style={{ maxHeight }}
        tabIndex={0}
      >
        <code className="font-mono text-foreground">{code}</code>
      </pre>
    </div>
  );
}
