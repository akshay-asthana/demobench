import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';

const DEFAULT_PATH = './data/demobench.db';

/**
 * Where the SQLite file lives.
 *
 * Configurable via `DATABASE_PATH` so a self-hoster can put it on a mounted
 * volume, and relative paths resolve against the process working directory
 * rather than this package — otherwise `npm run dev` from the repo root and from
 * the app directory would use two different databases.
 *
 * The parent directory is created eagerly: better-sqlite3 will not create it,
 * and a missing `./data` is the single most common first-run failure.
 */
export function resolveDatabasePath(): string {
  const configured = process.env.DATABASE_PATH?.trim() || DEFAULT_PATH;
  const absolute = isAbsolute(configured) ? configured : resolve(process.cwd(), configured);

  mkdirSync(dirname(absolute), { recursive: true });
  return absolute;
}
