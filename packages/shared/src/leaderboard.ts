import { z } from 'zod';
import { categorySchema, tagSchema } from './taxonomy';
import type { ProviderId } from './providers';

/**
 * The six ways to rank. `mostVoted` and `highestRated` differ: the first is raw
 * vote count (rewards models that appear in popular benchmarks), the second is
 * win *rate* across benchmarks entered (rewards models that win consistently).
 */
export const LEADERBOARD_METRICS = [
  'mostVoted',
  'highestRated',
  'lowestCost',
  'fastest',
  'lowestTokens',
] as const;
export const leaderboardMetricSchema = z.enum(LEADERBOARD_METRICS);
export type LeaderboardMetric = z.infer<typeof leaderboardMetricSchema>;

export const LEADERBOARD_METRIC_META: Readonly<
  Record<LeaderboardMetric, { label: string; description: string; direction: 'asc' | 'desc'; unit: string }>
> = {
  mostVoted: {
    label: 'Most voted',
    description: 'Total community votes across every published benchmark.',
    direction: 'desc',
    unit: 'votes',
  },
  highestRated: {
    label: 'Highest rated',
    description: 'Share of benchmarks entered that the model won.',
    direction: 'desc',
    unit: 'win rate',
  },
  lowestCost: {
    label: 'Lowest cost',
    description: 'Mean USD spent per benchmark artifact.',
    direction: 'asc',
    unit: 'USD / run',
  },
  fastest: {
    label: 'Fastest',
    description: 'Median wall-clock latency to a finished artifact.',
    direction: 'asc',
    unit: 'latency',
  },
  lowestTokens: {
    label: 'Lowest token usage',
    description: 'Mean total tokens consumed per artifact.',
    direction: 'asc',
    unit: 'tokens',
  },
};

export const leaderboardScopeSchema = z.union([
  z.object({ kind: z.literal('global') }),
  z.object({ kind: z.literal('category'), category: categorySchema }),
  z.object({ kind: z.literal('tag'), tag: tagSchema }),
]);
export type LeaderboardScope = z.infer<typeof leaderboardScopeSchema>;

export const leaderboardQuerySchema = z.object({
  metric: leaderboardMetricSchema.default('mostVoted'),
  scope: leaderboardScopeSchema.default({ kind: 'global' }),
  limit: z.number().int().min(1).max(100).default(25),
});
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;

export interface LeaderboardRow {
  rank: number;
  provider: ProviderId;
  modelId: string;
  modelName: string;
  /** Benchmarks this model produced a successful artifact for, within scope. */
  benchmarksEntered: number;
  benchmarksWon: number;
  totalVotes: number;
  winRate: number;
  avgCostUsd: number;
  medianLatencyMs: number;
  avgTotalTokens: number;
  /** The value the current metric sorts on, pre-extracted for the UI. */
  metricValue: number;
}

/**
 * Models with too few entries produce noisy win rates, so they are ranked but
 * flagged rather than hidden — hiding them would quietly bias the board toward
 * whichever models an admin happens to run most.
 */
export const MIN_ENTRIES_FOR_CONFIDENCE = 3;

export function isLowConfidence(row: Pick<LeaderboardRow, 'benchmarksEntered'>): boolean {
  return row.benchmarksEntered < MIN_ENTRIES_FOR_CONFIDENCE;
}

export function metricValueOf(row: Omit<LeaderboardRow, 'rank' | 'metricValue'>, metric: LeaderboardMetric): number {
  switch (metric) {
    case 'mostVoted':
      return row.totalVotes;
    case 'highestRated':
      return row.winRate;
    case 'lowestCost':
      return row.avgCostUsd;
    case 'fastest':
      return row.medianLatencyMs;
    case 'lowestTokens':
      return row.avgTotalTokens;
  }
}

export function sortLeaderboard<T extends { metricValue: number; benchmarksEntered: number }>(
  rows: T[],
  metric: LeaderboardMetric,
): T[] {
  const { direction } = LEADERBOARD_METRIC_META[metric];
  return [...rows].sort((a, b) => {
    // A model with zero entries has a meaningless metric value; sink it.
    if (a.benchmarksEntered === 0 && b.benchmarksEntered > 0) return 1;
    if (b.benchmarksEntered === 0 && a.benchmarksEntered > 0) return -1;
    const delta = direction === 'asc' ? a.metricValue - b.metricValue : b.metricValue - a.metricValue;
    return delta !== 0 ? delta : b.benchmarksEntered - a.benchmarksEntered;
  });
}
