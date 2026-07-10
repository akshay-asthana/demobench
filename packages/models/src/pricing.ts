import type { CostBreakdown, ModelDescriptor, ModelTarget, TokenUsage } from '@demobench/shared';
import { ZERO_COST } from '@demobench/shared';
import { findModel } from './catalog';

const PER_MILLION = 1_000_000;

/**
 * Computes the USD cost of a single generation.
 *
 * Two rules that are easy to get wrong and matter for a benchmark that ranks
 * models by cost:
 *
 * 1. Cached prompt tokens are billed at the provider's cached rate, not the
 *    full input rate. Charging them at full rate would penalise providers that
 *    happen to cache aggressively.
 * 2. Reasoning tokens are billed as *output* by every provider that reports
 *    them separately, and are already included in `completionTokens` by the
 *    adapters. They are not added again here.
 *
 * A model absent from the catalog returns `priced: false` rather than a made-up
 * number, so the UI can say "unpriced" instead of quietly reporting $0.
 *
 * `descriptor` overrides the catalog. The hosted app stores prices in Postgres,
 * per source: the same model costs one amount through Anthropic and another
 * through OpenRouter, and the caller knows which one is live.
 */
export function computeCost(
  target: Pick<ModelTarget, 'provider' | 'modelId'>,
  usage: TokenUsage,
  descriptor?: ModelDescriptor,
): CostBreakdown {
  const model = descriptor ?? findModel(target);
  if (!model) return ZERO_COST;

  const { pricing } = model;
  const cached = Math.min(usage.cachedPromptTokens, usage.promptTokens);
  const uncached = usage.promptTokens - cached;

  const cachedRate = pricing.cachedInput ?? pricing.input;
  const inputCost = (uncached * pricing.input + cached * cachedRate) / PER_MILLION;
  const outputCost = (usage.completionTokens * pricing.output) / PER_MILLION;

  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    priced: true,
  };
}

/** Sums a set of cost breakdowns; unpriced entries make the total unpriced. */
export function sumCosts(costs: readonly CostBreakdown[]): CostBreakdown {
  if (costs.length === 0) return ZERO_COST;
  return costs.reduce<CostBreakdown>(
    (acc, cost) => ({
      inputCost: acc.inputCost + cost.inputCost,
      outputCost: acc.outputCost + cost.outputCost,
      totalCost: acc.totalCost + cost.totalCost,
      priced: acc.priced && cost.priced,
    }),
    { ...ZERO_COST, priced: true },
  );
}

/**
 * A cost estimate before a run, so the admin sees roughly what a benchmark will
 * spend before spending it. Output tokens are unknowable in advance, so the
 * caller supplies an assumed output length.
 */
export function estimateCost(
  targets: readonly ModelTarget[],
  promptTokens: number,
  assumedOutputTokens: number,
  lookup: (target: Pick<ModelTarget, 'provider' | 'modelId'>) => ModelDescriptor | undefined = findModel,
): CostBreakdown {
  return sumCosts(
    targets.map((target) =>
      computeCost(
        target,
        {
          promptTokens,
          completionTokens: assumedOutputTokens,
          totalTokens: promptTokens + assumedOutputTokens,
          cachedPromptTokens: 0,
          reasoningTokens: 0,
        },
        lookup(target),
      ),
    ),
  );
}

/**
 * Rough token estimate for pre-run cost projection only. Never used for billing
 * or for anything stored — the adapters always report the provider's own count.
 * Approximates the ~4 characters/token ratio typical of English prose.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
