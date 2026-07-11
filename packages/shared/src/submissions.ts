import { z } from 'zod';
import { categorySchema } from './taxonomy';

/* -------------------------------------------------------------------------- */
/*                             Prompt submissions                              */
/* -------------------------------------------------------------------------- */

/**
 * A prompt proposed by a reader, for an admin to run.
 *
 * The upvote list is the queue: what the community most wants to see tested
 * rises to the top, and an admin runs down the list. That is the whole point —
 * a submission is a *request*, not a benchmark, and it stays a request until an
 * admin spends money on it.
 *
 *   - `live`     — visible and upvotable. The default; there is no approval queue.
 *   - `hidden`   — removed by an admin. The row survives so its upvotes are not
 *                  silently recycled if it is ever restored.
 *   - `promoted` — an admin ran it and published the benchmark. `benchmarkId`
 *                  points at the result, so the submission becomes a permanent
 *                  link to the comparison it caused, rather than dead weight at
 *                  the top of the list.
 */
export const SUBMISSION_STATUSES = ['live', 'hidden', 'promoted'] as const;
export const submissionStatusSchema = z.enum(SUBMISSION_STATUSES);
export type SubmissionStatus = z.infer<typeof submissionStatusSchema>;

export const SUBMISSION_SORTS = ['top', 'newest'] as const;
export const submissionSortSchema = z.enum(SUBMISSION_SORTS);
export type SubmissionSort = z.infer<typeof submissionSortSchema>;

export const MAX_SUBMISSION_PROMPT_LENGTH = 20_000;

export const createSubmissionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Give it a title of at least 3 characters.')
    .max(140, 'Titles are capped at 140 characters.'),
  prompt: z
    .string()
    .trim()
    .min(10, 'A prompt needs at least 10 characters.')
    .max(
      MAX_SUBMISSION_PROMPT_LENGTH,
      `Prompts are capped at ${MAX_SUBMISSION_PROMPT_LENGTH} characters.`,
    ),
  /** Optional: the submitter may not know where their idea belongs. */
  category: categorySchema.nullish(),
});
export type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;

export const setSubmissionStatusSchema = z.object({
  submissionId: z.string().min(1),
  status: submissionStatusSchema,
  /** Required when promoting: the benchmark this submission became. */
  benchmarkId: z.string().min(1).nullish(),
});

export interface SubmissionAuthor {
  id: string;
  name: string | null;
  handle: string;
  image: string | null;
}

export interface SubmissionEntry {
  id: string;
  title: string;
  prompt: string;
  category: z.infer<typeof categorySchema> | null;
  status: SubmissionStatus;
  /** Set once an admin has run and published this prompt. */
  benchmarkSlug: string | null;
  author: SubmissionAuthor;
  upvotes: number;
  viewerHasUpvoted: boolean;
  createdAt: Date;
}
