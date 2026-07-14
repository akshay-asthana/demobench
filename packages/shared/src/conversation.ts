import { z } from 'zod';
import { ARTIFACT_INSTRUCTION, ESCAPE_KEY_INSTRUCTION, ONE_SHOT_INSTRUCTION } from './benchmark';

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

/**
 * Said once, in the system prompt of a conversation run, instead of being
 * re-appended to every follow-up message the operator sends.
 */
export const FOLLOW_UP_INSTRUCTION =
  'On every follow-up, apply the requested change and respond with the complete, updated, self-contained HTML document — never a diff, a fragment, or a description of the change.';

/* -------------------------------------------------------------------------- */
/*                              The system prompt                              */
/* -------------------------------------------------------------------------- */

/**
 * The one place DemoBench speaks to a model.
 *
 * Everything the benchmark itself has to say — the artifact contract, the
 * reserved Escape key, and the promise about how many shots the model gets —
 * goes in the system prompt, and the user message is left as exactly the text
 * the operator wrote. Previously the contract was appended to the user's prompt
 * *and* an operator could put a system prompt on the run that repeated it, so a
 * model could be told the same rule twice in two voices, and the challenge page
 * showed a prompt that was not the string that had been sent.
 *
 * The operator's own system prompt, when there is one, is appended below the
 * benchmark's rules: it can add to the brief, not overwrite the contract that
 * makes the results comparable.
 *
 * Composed at dispatch, from the run's stored snapshot — so a run always reports
 * the operator text it was given, and the framing around it is a function of the
 * mode rather than a second thing to store.
 */
export function composeSystemPrompt(mode: RunMode, operatorSystemPrompt?: string | null): string {
  const closing = mode === 'one-shot' ? ONE_SHOT_INSTRUCTION : CONVERSATION_INSTRUCTION;

  const sections = [
    closing,
    ARTIFACT_INSTRUCTION,
    ESCAPE_KEY_INSTRUCTION,
    ...(mode === 'conversation' ? [FOLLOW_UP_INSTRUCTION] : []),
  ];

  const operator = operatorSystemPrompt?.trim();
  if (operator) sections.push(operator);

  return sections.join('\n\n');
}

/* -------------------------------------------------------------------------- */
/*                                  Messages                                   */
/* -------------------------------------------------------------------------- */

export const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/**
 * What actually goes in the user message: the operator's text, and nothing else.
 *
 * The instructions that used to be bolted onto the end of it now live in the
 * system prompt (see `composeSystemPrompt`). The function survives because the
 * whole pipeline is built around a *composed* prompt being stored on the turn
 * and replayed byte-for-byte by retries and by models added later — and that
 * remains true; the composition is simply the identity now. Runs recorded before
 * this change keep their appended text in `run_turns.composed_prompt`, which is
 * what those models really saw, and is never rewritten.
 */
export function composeTurn(prompt: string, _mode: RunMode, _turnIndex: number): string {
  return prompt.trim();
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
