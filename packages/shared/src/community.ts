import { z } from 'zod';
import { providerIdSchema } from './providers';

/* -------------------------------------------------------------------------- */
/*                                   Voting                                    */
/* -------------------------------------------------------------------------- */

/**
 * One vote per user per benchmark. The vote names the *result* the user thinks
 * won, which is what makes the leaderboard a model ranking rather than a
 * benchmark popularity contest.
 */
export const voteSchema = z.object({
  benchmarkId: z.string().min(1),
  resultId: z.string().min(1),
});
export type VoteInput = z.infer<typeof voteSchema>;

export const voteTallySchema = z.object({
  resultId: z.string(),
  provider: providerIdSchema,
  modelId: z.string(),
  votes: z.number().int().nonnegative(),
  share: z.number().min(0).max(1),
});
export type VoteTally = z.infer<typeof voteTallySchema>;

export function computeTallies(
  rows: readonly { resultId: string; provider: string; modelId: string; votes: number }[],
): VoteTally[] {
  const total = rows.reduce((sum, r) => sum + r.votes, 0);
  return rows.map((r) => ({
    resultId: r.resultId,
    provider: providerIdSchema.parse(r.provider),
    modelId: r.modelId,
    votes: r.votes,
    share: total === 0 ? 0 : r.votes / total,
  }));
}

/* -------------------------------------------------------------------------- */
/*                                  Comments                                   */
/* -------------------------------------------------------------------------- */

export const COMMENT_SORTS = ['top', 'newest'] as const;
export const commentSortSchema = z.enum(COMMENT_SORTS);
export type CommentSort = z.infer<typeof commentSortSchema>;

export const MAX_COMMENT_LENGTH = 2_000;

export const createCommentSchema = z.object({
  benchmarkId: z.string().min(1),
  body: z
    .string()
    .trim()
    .min(1, 'Say something first.')
    .max(MAX_COMMENT_LENGTH, `Comments are capped at ${MAX_COMMENT_LENGTH} characters.`),
  /**
   * Instagram-style: exactly one level of nesting. A reply's parent must be a
   * root comment. Replying to a reply attaches to that reply's parent instead,
   * which the server enforces — see `resolveParentId`.
   */
  parentId: z.string().min(1).nullable().default(null),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

/**
 * Collapses a reply-to-a-reply onto the root comment, so the tree can never
 * exceed one level regardless of what the client sends.
 */
export function resolveParentId(
  requestedParentId: string | null,
  requestedParentsOwnParentId: string | null | undefined,
): string | null {
  if (!requestedParentId) return null;
  return requestedParentsOwnParentId ?? requestedParentId;
}

export interface CommentAuthor {
  id: string;
  name: string | null;
  handle: string;
  image: string | null;
}

export interface CommentNode {
  id: string;
  body: string;
  author: CommentAuthor;
  createdAt: Date;
  editedAt: Date | null;
  upvotes: number;
  viewerHasUpvoted: boolean;
  isDeleted: boolean;
  replies: CommentNode[];
  replyCount: number;
}

/* -------------------------------------------------------------------------- */
/*                                 Favourites                                  */
/* -------------------------------------------------------------------------- */

export const favouriteSchema = z.object({ benchmarkId: z.string().min(1) });
export type FavouriteInput = z.infer<typeof favouriteSchema>;
