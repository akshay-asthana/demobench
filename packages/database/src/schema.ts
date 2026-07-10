import { relations, sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { GenerationParams } from '@demobench/shared';

/**
 * The local benchmark database.
 *
 * Deliberately smaller than the hosted schema: no users, no votes, no comments,
 * no moderation. A self-hosted engine has exactly one operator, so everything
 * that exists to mediate between many people is absent.
 *
 * SQLite has no native boolean or timestamp. Booleans are `integer` with a
 * `{ mode: 'boolean' }` codec, and times are stored as Unix epoch integers with
 * `{ mode: 'timestamp' }`, which Drizzle converts to `Date` on read.
 */

const now = sql`(unixepoch())`;

/* -------------------------------------------------------------------------- */
/*                                  Settings                                   */
/* -------------------------------------------------------------------------- */

/**
 * A key/value store for API keys and preferences.
 *
 * API keys are stored here rather than in the environment because the whole
 * point of the open-source app is that you install it and paste your keys into
 * Settings. They never leave this machine, and they are never sent to a client:
 * every read happens in a server action or route handler.
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(now),
});

/* -------------------------------------------------------------------------- */
/*                                   Prompts                                   */
/* -------------------------------------------------------------------------- */

export const prompts = sqliteTable(
  'prompts',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    prompt: text('prompt').notNull(),
    description: text('description'),

    category: text('category').notNull().default('games'),
    difficulty: text('difficulty').notNull().default('medium'),
    /** JSON array of tag slugs. A join table is overkill for a single-user app. */
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default([]),

    /** Free-text grouping. Null means the root. */
    folder: text('folder'),

    generationParams: text('generation_params', { mode: 'json' })
      .$type<GenerationParams>()
      .notNull(),

    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(now),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(now),
  },
  (table) => [index('prompts_folder_idx').on(table.folder), index('prompts_created_idx').on(table.createdAt)],
);

/* -------------------------------------------------------------------------- */
/*                                    Runs                                     */
/* -------------------------------------------------------------------------- */

export const runs = sqliteTable(
  'runs',
  {
    id: text('id').primaryKey(),
    promptId: text('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),

    status: text('status').notNull().default('queued'),
    composedPrompt: text('composed_prompt').notNull(),
    generationParams: text('generation_params', { mode: 'json' }).$type<GenerationParams>().notNull(),

    startedAt: integer('started_at', { mode: 'timestamp' }),
    completedAt: integer('completed_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(now),
  },
  (table) => [index('runs_prompt_idx').on(table.promptId, table.createdAt)],
);

export const results = sqliteTable(
  'results',
  {
    id: text('id').primaryKey(),
    runId: text('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),

    provider: text('provider').notNull(),
    modelId: text('model_id').notNull(),
    modelVersion: text('model_version'),

    status: text('status').notNull().default('queued'),
    completion: text('completion'),
    html: text('html'),

    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    totalTokens: integer('total_tokens').notNull().default(0),
    cachedPromptTokens: integer('cached_prompt_tokens').notNull().default(0),
    reasoningTokens: integer('reasoning_tokens').notNull().default(0),

    inputCost: real('input_cost').notNull().default(0),
    outputCost: real('output_cost').notNull().default(0),
    totalCost: real('total_cost').notNull().default(0),
    priced: integer('priced', { mode: 'boolean' }).notNull().default(false),

    latencyMs: integer('latency_ms'),
    timeToFirstTokenMs: integer('time_to_first_token_ms'),
    samplingParamsOmitted: integer('sampling_params_omitted', { mode: 'boolean' })
      .notNull()
      .default(false),

    errorMessage: text('error_message'),

    startedAt: integer('started_at', { mode: 'timestamp' }),
    completedAt: integer('completed_at', { mode: 'timestamp' }),
  },
  (table) => [
    uniqueIndex('results_run_target_key').on(table.runId, table.provider, table.modelId),
    index('results_run_idx').on(table.runId),
  ],
);

/* -------------------------------------------------------------------------- */
/*                                  Relations                                  */
/* -------------------------------------------------------------------------- */

export const promptsRelations = relations(prompts, ({ many }) => ({ runs: many(runs) }));

export const runsRelations = relations(runs, ({ one, many }) => ({
  prompt: one(prompts, { fields: [runs.promptId], references: [prompts.id] }),
  results: many(results),
}));

export const resultsRelations = relations(results, ({ one }) => ({
  run: one(runs, { fields: [results.runId], references: [runs.id] }),
}));
