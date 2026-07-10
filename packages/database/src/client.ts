import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';
import { resolveDatabasePath } from './path';

const globalForDb = globalThis as unknown as {
  __demobenchSqlite: Database.Database | undefined;
};

/**
 * The bootstrap schema.
 *
 * Applied on every start with `IF NOT EXISTS`, so a fresh clone runs `npm run
 * dev` and works — no migrate step, no Docker, nothing to remember. Drizzle Kit
 * migrations remain available for anyone evolving the schema, but the
 * out-of-the-box path must not require them.
 */
const BOOTSTRAP = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'games',
  difficulty TEXT NOT NULL DEFAULT 'medium',
  tags TEXT NOT NULL DEFAULT '[]',
  folder TEXT,
  generation_params TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS prompts_folder_idx ON prompts (folder);
CREATE INDEX IF NOT EXISTS prompts_created_idx ON prompts (created_at);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued',
  composed_prompt TEXT NOT NULL,
  generation_params TEXT NOT NULL,
  started_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS runs_prompt_idx ON runs (prompt_id, created_at);

CREATE TABLE IF NOT EXISTS results (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model_id TEXT NOT NULL,
  model_version TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  completion TEXT,
  html TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  cached_prompt_tokens INTEGER NOT NULL DEFAULT 0,
  reasoning_tokens INTEGER NOT NULL DEFAULT 0,
  input_cost REAL NOT NULL DEFAULT 0,
  output_cost REAL NOT NULL DEFAULT 0,
  total_cost REAL NOT NULL DEFAULT 0,
  priced INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER,
  time_to_first_token_ms INTEGER,
  sampling_params_omitted INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at INTEGER,
  completed_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS results_run_target_key ON results (run_id, provider, model_id);
CREATE INDEX IF NOT EXISTS results_run_idx ON results (run_id);
`;

function createConnection(): Database.Database {
  const connection = new Database(resolveDatabasePath());

  // WAL lets a read (the results page) proceed while a write (a run finishing)
  // is in flight. Without it, a long benchmark run blocks the whole UI.
  connection.pragma('journal_mode = WAL');
  // SQLite does not enforce foreign keys unless asked, so `ON DELETE CASCADE`
  // on runs and results would silently do nothing.
  connection.pragma('foreign_keys = ON');
  connection.pragma('busy_timeout = 5000');

  connection.exec(BOOTSTRAP);
  return connection;
}

const connection = globalForDb.__demobenchSqlite ?? createConnection();
if (process.env.NODE_ENV !== 'production') globalForDb.__demobenchSqlite = connection;

export const db = drizzle(connection, { schema });

export type Database = typeof db;
export { schema };
