import { PROVIDERS, type ProviderId } from '@demobench/shared';
import { cn } from '@demobench/utils';

/**
 * A provider chip. The dot is the provider's own brand colour, not the app
 * accent — the comparison grid is scanned by provider, and five identical green
 * chips would be useless. The colour is applied inline because it comes from
 * data, not from the theme, and must be identical in light and dark.
 */
export function ProviderBadge({
  provider,
  className,
  showName = true,
}: {
  provider: ProviderId;
  className?: string;
  showName?: boolean;
}) {
  const descriptor = PROVIDERS[provider];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs font-medium',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
        style={{ backgroundColor: descriptor.accent }}
      />
      {showName && <span>{descriptor.name}</span>}
      <span className="sr-only">Provider: {descriptor.name}</span>
    </span>
  );
}
