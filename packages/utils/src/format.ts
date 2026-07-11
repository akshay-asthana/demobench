/* -------------------------------------------------------------------------- */
/*                                   Money                                     */
/* -------------------------------------------------------------------------- */

/**
 * Every formatter here accepts null.
 *
 * A metric is null when DemoBench never measured it — a pasted answer whose
 * operator did not type in token counts, or a result whose stats an admin has
 * hidden. That is a different claim from `0`, and the two must never render the
 * same way, or the reader is told the model answered for free when the truth is
 * that nobody knows. Null renders as an em-dash, the app's existing "no value"
 * glyph; `0` still renders as zero.
 */
export type MaybeNumber = number | null | undefined;

const NOT_AVAILABLE = '—';

/**
 * Benchmark costs live in an awkward range: a cheap model might cost $0.0003
 * and an expensive reasoning run $2.40. A fixed number of decimals is wrong for
 * one end or the other, so precision follows magnitude.
 */
export function formatCost(usd: MaybeNumber): string {
  if (usd == null || !Number.isFinite(usd) || usd < 0) return NOT_AVAILABLE;
  if (usd === 0) return '$0';
  if (usd < 0.01) return `$${usd.toFixed(5).replace(/0+$/, '').replace(/\.$/, '')}`;
  if (usd < 1) return `$${usd.toFixed(4)}`;
  if (usd < 100) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

/** Compact form for dense tables and chart axes. */
export function formatCostCompact(usd: MaybeNumber): string {
  if (usd == null || !Number.isFinite(usd)) return NOT_AVAILABLE;
  if (usd === 0) return '$0';
  if (usd < 0.001) return '<$0.001';
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

/* -------------------------------------------------------------------------- */
/*                                   Numbers                                   */
/* -------------------------------------------------------------------------- */

const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const plainFormatter = new Intl.NumberFormat('en-US');

export function formatNumber(value: MaybeNumber): string {
  if (value == null || !Number.isFinite(value)) return NOT_AVAILABLE;
  return plainFormatter.format(Math.round(value));
}

export function formatCompact(value: MaybeNumber): string {
  if (value == null || !Number.isFinite(value)) return NOT_AVAILABLE;
  return value < 1000 ? String(Math.round(value)) : compactFormatter.format(value);
}

export function formatTokens(tokens: MaybeNumber): string {
  return formatCompact(tokens);
}

export function formatPercent(fraction: MaybeNumber, decimals = 0): string {
  if (fraction == null || !Number.isFinite(fraction)) return NOT_AVAILABLE;
  return `${(fraction * 100).toFixed(decimals)}%`;
}

/* -------------------------------------------------------------------------- */
/*                                  Duration                                   */
/* -------------------------------------------------------------------------- */

export function formatLatency(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export function formatDuration(ms: number): string {
  return formatLatency(ms);
}

/* -------------------------------------------------------------------------- */
/*                                    Bytes                                    */
/* -------------------------------------------------------------------------- */

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), BYTE_UNITS.length - 1);
  const value = bytes / 1024 ** exponent;
  const unit = BYTE_UNITS[exponent] ?? 'B';
  return `${value.toFixed(exponent === 0 ? 0 : 1)} ${unit}`;
}

/* -------------------------------------------------------------------------- */
/*                                    Dates                                    */
/* -------------------------------------------------------------------------- */

const DIVISIONS: readonly { amount: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { amount: 60, unit: 'second' },
  { amount: 60, unit: 'minute' },
  { amount: 24, unit: 'hour' },
  { amount: 7, unit: 'day' },
  { amount: 4.34524, unit: 'week' },
  { amount: 12, unit: 'month' },
  { amount: Number.POSITIVE_INFINITY, unit: 'year' },
];

const relativeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function formatRelativeTime(date: Date | string | number, now: Date = new Date()): string {
  const target = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(target.getTime())) return '—';

  let duration = (target.getTime() - now.getTime()) / 1000;
  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return relativeFormatter.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return '—';
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatDate(date: Date | string | number): string {
  const target = date instanceof Date ? date : new Date(date);
  return Number.isNaN(target.getTime()) ? '—' : dateFormatter.format(target);
}

export function formatDateTime(date: Date | string | number): string {
  const target = date instanceof Date ? date : new Date(date);
  return Number.isNaN(target.getTime()) ? '—' : dateTimeFormatter.format(target);
}

/** Stable ISO for `<time dateTime>` so SSR and client markup agree. */
export function toISO(date: Date | string | number): string {
  const target = date instanceof Date ? date : new Date(date);
  return Number.isNaN(target.getTime()) ? '' : target.toISOString();
}
