/** Lowercase, hyphenated, ASCII-safe. Matches `slugSchema` in @demobench/shared. */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

/**
 * Appends `-2`, `-3`, … until the slug is free. The caller supplies the
 * existence check so this stays storage-agnostic.
 */
export async function uniqueSlug(
  base: string,
  exists: (candidate: string) => Promise<boolean>,
): Promise<string> {
  const root = slugify(base) || 'benchmark';
  if (!(await exists(root))) return root;

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${root.slice(0, 76)}-${suffix}`;
    if (!(await exists(candidate))) return candidate;
  }
  return `${root.slice(0, 70)}-${Date.now().toString(36)}`;
}

/** Deterministic, URL-safe handle derived from a display name plus a suffix. */
export function handleFromName(name: string | null, seed: string): string {
  const base = slugify(name ?? '').replace(/-/g, '') || 'user';
  return `${base.slice(0, 18)}${seed.slice(0, 4).toLowerCase()}`;
}
