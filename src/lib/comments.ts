/** What a comment is about: a proposal, or one of its subtexts. */
export type CommentTarget = { proposalId: number; subtextId?: number };

/** Length limits, in characters, after trimming. */
export const COMMENT_LIMITS = { min: 2, max: 2_000 } as const;
