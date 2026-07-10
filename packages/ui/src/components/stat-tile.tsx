import type { ReactNode } from 'react';
import { cn } from '@demobench/utils';

/**
 * A labelled metric. Used for the Tokens / Time / Cost row under each artifact
 * preview and for the Model / Provider / Time / Date row on the detail view.
 *
 * The value uses tabular figures so that a column of costs or latencies aligns
 * on the decimal point down the page.
 */
export function StatTile({
  label,
  value,
  hint,
  emphasis = false,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  /** Highlights the winning value in a comparison. */
  emphasis?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div
        className={cn(
          'tabular mt-0.5 truncate text-sm font-semibold',
          emphasis ? 'text-primary' : 'text-foreground',
        )}
        title={hint}
      >
        {value}
      </div>
    </div>
  );
}

/** A horizontal row of stat tiles, evenly distributed. */
export function StatRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-flow-col auto-cols-fr gap-4', className)}>{children}</div>;
}
