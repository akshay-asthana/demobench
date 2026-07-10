import { z } from 'zod';
import { ARTIFACT_INSTRUCTION, ONE_SHOT_INSTRUCTION } from './benchmark';

/* -------------------------------------------------------------------------- */
/*                                  Run modes                                  */
/* -------------------------------------------------------------------------- */

/**
 * How many chances a model gets, decided before the first request is dispatched.
 *
 * This has to be declared up front rather than discovered later, because the
 * choice changes what the model is *told*. A one-shot run ends its prompt with
 * "There will be no follow-up prompts, retries, or corrections." If the operator
 * then sends a follow-up, that sentence was a lie, and the model's decision to
 * spend its single answer on a complete artifact — rather than a first draft —
 * was made on false information.
 *
 * So: `one-shot` sends the one-shot instruction and accepts exactly one turn.
 * `conversation` never sends it, tells the model follow-ups are coming, and
 * counts the shots each model consumed. The two are not comparable, and nothing
 * in the schema or the UI pretends otherwise.
 */
export const RUN_MODES = ['one-shot', 'conversation'] as const;
export const runModeSchema = z.enum(RUN_MODES);
export type RunMode = z.infer<typeof runModeSchema>;

export const RUN_MODE_LABELS: Readonly<Record<RunMode, string>> = {
  'one-shot': 'One shot',
  conversation: 'Conversation',
};

/**
 * Replaces ONE_SHOT_INSTRUCTION in conversation mode. A model that knows it can
 * be corrected behaves differently from one that cannot — that difference is the
 * point of the mode, and hiding it would make the run unreproducible.
 */
export const CONVERSATION_INSTRUCTION =
  'You are participating in DemoBench. This is a public benchmark. You may receive follow-up instructions asking you to revise your work. Produce your highest-quality answer at every turn.';

/** Prepended to every turn after the first, so the artifact contract still binds. */
export const FOLLOW_UP_INSTRUCTION =
  'Apply the requested change and respond with the complete, updated, self-contained HTML document. Output only the HTML document.';

/* -------------------------------------------------------------------------- */
/*                                  Messages                                   */
/* -------------------------------------------------------------------------- */

export const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/**
 * The prompt for the first turn: the operator's text, the artifact contract, and
 * the instruction that corresponds to the run's mode.
 */
export function composeFirstTurn(prompt: string, mode: RunMode): string {
  const closing = mode === 'one-shot' ? ONE_SHOT_INSTRUCTION : CONVERSATION_INSTRUCTION;
  return `${prompt.trim()}\n\n${ARTIFACT_INSTRUCTION}\n\n${closing}`;
}

/** The prompt for every subsequent turn. Only ever used in conversation mode. */
export function composeFollowUpTurn(prompt: string): string {
  return `${prompt.trim()}\n\n${FOLLOW_UP_INSTRUCTION}`;
}

export function composeTurn(prompt: string, mode: RunMode, turnIndex: number): string {
  return turnIndex === 0 ? composeFirstTurn(prompt, mode) : composeFollowUpTurn(prompt);
}

/**
 * Builds the message list for one model's next request.
 *
 * `history` holds only the turns *this model* received, paired with the answers
 * it gave. Models addressed by different subsets of turns therefore carry
 * different contexts — which is exactly what the operator asked for when they
 * chose to send a follow-up to some models and not others, and why `shot` is
 * recorded per model rather than per run.
 *
 * A model whose previous answer failed contributes no assistant message: there
 * is nothing it said to reply to, and fabricating an empty turn would teach it
 * that empty answers are acceptable.
 */
export function buildMessages(
  history: readonly { prompt: string; completion: string | null }[],
  nextPrompt: string,
): ChatMessage[] {
  const messages: ChatMessage[] = [];

  for (const turn of history) {
    messages.push({ role: 'user', content: turn.prompt });
    if (turn.completion) messages.push({ role: 'assistant', content: turn.completion });
  }

  messages.push({ role: 'user', content: nextPrompt });
  return messages;
}

/** How many turns this model has been asked, including the one being dispatched. */
export function shotNumber(history: readonly unknown[]): number {
  return history.length + 1;
}
