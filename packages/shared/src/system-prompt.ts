import { z } from 'zod';

/**
 * A named, reusable system prompt.
 *
 * Separate from the benchmark prompt because it answers a different question.
 * The benchmark prompt is *what to build*; the system prompt is *who is
 * building it* — a persona, a house style, a set of constraints. The same
 * benchmark run twice under two system prompts is a fair test of the system
 * prompt; the same system prompt across two models is a fair test of the models.
 *
 * A run may have no system prompt at all, which is the default. That is not the
 * same as an empty one: providers treat an empty system string as a present-but-
 * blank instruction, and the difference shows up in token counts.
 */
export const systemPromptSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  content: z.string().min(1).max(20_000),
  description: z.string().max(500).nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type SystemPrompt = z.infer<typeof systemPromptSchema>;

export const createSystemPromptSchema = z.object({
  name: z.string().min(1, 'A system prompt needs a name.').max(80),
  content: z.string().min(1, 'A system prompt cannot be empty.').max(20_000),
  description: z.string().max(500).optional(),
});
export type CreateSystemPromptInput = z.infer<typeof createSystemPromptSchema>;

export const updateSystemPromptSchema = createSystemPromptSchema.extend({
  id: z.string().min(1),
});

/**
 * The id of the system prompt a run uses, or null for none.
 *
 * Null is a first-class choice, not a missing value. Most benchmarks want the
 * model's own default behaviour, and injecting a system prompt "just to have
 * one" would quietly change what is being measured.
 */
export const systemPromptSelectionSchema = z.string().min(1).nullable();
