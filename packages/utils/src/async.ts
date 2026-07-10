/**
 * Runs `tasks` with at most `limit` in flight, preserving input order in the
 * output and never rejecting: each slot resolves to a tagged settled result.
 *
 * The runner needs exactly this shape — one slow or failing model must not
 * abort the other models in the same benchmark run.
 */
export type Settled<T> =
  | { status: 'fulfilled'; value: T }
  | { status: 'rejected'; reason: unknown };

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<Settled<R>[]> {
  if (items.length === 0) return [];
  const effectiveLimit = Math.max(1, Math.min(limit, items.length));
  const results = new Array<Settled<R>>(items.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      const item = items[index] as T;
      try {
        results[index] = { status: 'fulfilled', value: await task(item, index) };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  }

  await Promise.all(Array.from({ length: effectiveLimit }, worker));
  return results;
}

/** Rejects with `reason` if `promise` has not settled within `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, reason: Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(reason), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries on transient failure with exponential backoff and full jitter.
 *
 * Deliberately NOT used for benchmark generation — a benchmark is one shot, and
 * retrying a model that produced a bad answer would corrupt the result. This is
 * for infrastructure calls (fetching model catalogues, health checks).
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: { attempts?: number; baseMs?: number; maxMs?: number; retryable?: (e: unknown) => boolean } = {},
): Promise<T> {
  const { attempts = 3, baseMs = 250, maxMs = 4_000, retryable = () => true } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1 || !retryable(error)) break;
      const ceiling = Math.min(maxMs, baseMs * 2 ** attempt);
      await sleep(Math.random() * ceiling);
    }
  }
  throw lastError;
}
