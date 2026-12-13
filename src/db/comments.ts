import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import type { CommentTarget } from "@/lib/comments";

import { db } from "./index";
import { commentUpvotes, comments, proposals, subtexts, user } from "./schema";

export type { CommentTarget };

/** Why someone can't comment (or find a comment helpful) now. */
export type CommentBlock = "signedOut" | "phone" | "closed" | "notFound";

/** Stages where the debate is open: until the result. */
const OPEN_STAGES = new Set(["framing", "building", "voting"]);

/** Whether the target exists, and whether its debate is open. */
async function getTargetState({ proposalId, subtextId }: CommentTarget) {
  const [row] = await db
    .select({ status: proposals.status })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (!row || row.status === "draft") return null;
  if (subtextId !== undefined) {
    const [subtext] = await db
      .select({ id: subtexts.id })
      .from(subtexts)
      .where(
        and(eq(subtexts.id, subtextId), eq(subtexts.proposalId, proposalId)),
      );
    if (!subtext) return null;
  }
  return { open: OPEN_STAGES.has(row.status) };
}

async function personBlock(userId: string | null) {
  if (!userId) return "signedOut" as const;
  const [person] = await db
    .select({ phoneVerified: user.phoneNumberVerified })
    .from(user)
    .where(eq(user.id, userId));
  if (!person) return "signedOut" as const;
  if (!person.phoneVerified) return "phone" as const;
}

/**
 * Whether `userId` can comment on the target. Anyone with a confirmed phone
 * number can take part in the debate, wherever they live; only voting is
 * limited to the people of the area.
 */
export async function commentBlock(
  userId: string | null,
  target: CommentTarget,
): Promise<CommentBlock | undefined> {
  const state = await getTargetState(target);
  if (!state) return "notFound";
  if (!state.open) return "closed";
  return personBlock(userId);
}

const sameTarget = ({ proposalId, subtextId }: CommentTarget) =>
  and(
    eq(comments.proposalId, proposalId),
    subtextId === undefined
      ? isNull(comments.subtextId)
      : eq(comments.subtextId, subtextId),
  );

export type AddCommentResult =
  | { ok: true; id: number }
  | { ok: false; error: CommentBlock | "parentNotFound" };

/** Adds a comment, or a reply to a top-level comment of the same target. */
export async function addComment(
  userId: string,
  target: CommentTarget,
  body: string,
  { parentId, now = new Date() }: { parentId?: number; now?: Date } = {},
): Promise<AddCommentResult> {
  const blocked = await commentBlock(userId, target);
  if (blocked) return { ok: false, error: blocked };

  if (parentId !== undefined) {
    const [parent] = await db
      .select({ id: comments.id })
      .from(comments)
      .where(
        and(
          eq(comments.id, parentId),
          sameTarget(target),
          isNull(comments.parentId),
          isNull(comments.deletedAt),
        ),
      );
    if (!parent) return { ok: false, error: "parentNotFound" };
  }

  const [created] = await db
    .insert(comments)
    .values({
      proposalId: target.proposalId,
      subtextId: target.subtextId,
      parentId,
      authorId: userId,
      body,
      createdAt: now,
    })
    .returning({ id: comments.id });
  return { ok: true, id: created!.id };
}

/** Deletes one of `userId`'s own comments; its replies stay. */
export async function deleteComment(userId: string, id: number) {
  const deleted = await db
    .update(comments)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(comments.id, id),
        eq(comments.authorId, userId),
        isNull(comments.deletedAt),
      ),
    )
    .returning({ id: comments.id });
  return deleted.length > 0;
}

export type UpvoteResult =
  { ok: true } | { ok: false; error: CommentBlock | "own" };

/**
 * Marks a comment as helpful for `userId`, or removes the mark with
 * `remove`. Helpful, not agreed with: a good argument for the other side
 * deserves it too.
 */
export async function setUpvoted(
  userId: string,
  commentId: number,
  { remove = false } = {},
): Promise<UpvoteResult> {
  const [comment] = await db
    .select({
      authorId: comments.authorId,
      proposalId: comments.proposalId,
      deletedAt: comments.deletedAt,
    })
    .from(comments)
    .where(eq(comments.id, commentId));
  if (!comment || comment.deletedAt) return { ok: false, error: "notFound" };
  if (comment.authorId === userId) return { ok: false, error: "own" };
  const blocked = await commentBlock(userId, {
    proposalId: comment.proposalId,
  });
  if (blocked) return { ok: false, error: blocked };

  if (remove) {
    await db
      .delete(commentUpvotes)
      .where(
        and(
          eq(commentUpvotes.commentId, commentId),
          eq(commentUpvotes.userId, userId),
        ),
      );
  } else {
    await db
      .insert(commentUpvotes)
      .values({ commentId, userId })
      .onConflictDoNothing();
  }
  return { ok: true };
}

export type CommentView = {
  id: number;
  /** Null once deleted or removed. */
  body: string | null;
  /** Whether a moderator removed it. */
  removed: boolean;
  authorName: string;
  createdAt: Date;
  upvotes: number;
  /** Whether the viewer wrote it. */
  mine: boolean;
  /** Whether the viewer found it helpful. */
  upvoted: boolean;
};

/**
 * The target's comments, most helpful first, each with its replies in the
 * order they were written. Deleted comments without replies are left out.
 */
export async function listComments(
  target: CommentTarget,
  viewerId: string | null,
) {
  const upvotes = sql<number>`(
    select count(*)::int from ${commentUpvotes}
    where ${commentUpvotes.commentId} = ${comments.id}
  )`;
  const rows = await db
    .select({
      id: comments.id,
      parentId: comments.parentId,
      body: comments.body,
      deleted: sql<boolean>`${comments.deletedAt} is not null`,
      removed: sql<boolean>`${comments.removedAt} is not null`,
      authorId: comments.authorId,
      authorName: user.name,
      createdAt: comments.createdAt,
      upvotes,
      upvoted: viewerId
        ? sql<boolean>`exists (
            select 1 from ${commentUpvotes}
            where ${commentUpvotes.commentId} = ${comments.id}
              and ${commentUpvotes.userId} = ${viewerId}
          )`
        : sql<boolean>`false`,
    })
    .from(comments)
    .innerJoin(user, eq(user.id, comments.authorId))
    .where(sameTarget(target))
    .orderBy(desc(upvotes), asc(comments.createdAt), asc(comments.id));

  const view = (row: (typeof rows)[number]): CommentView => ({
    id: row.id,
    body: row.deleted || row.removed ? null : row.body,
    removed: row.removed && !row.deleted,
    authorName: row.deleted || row.removed ? "" : row.authorName,
    createdAt: row.createdAt,
    upvotes: row.upvotes,
    mine: !row.deleted && !row.removed && row.authorId === viewerId,
    upvoted: row.upvoted,
  });
  const replies = rows
    .filter((row) => row.parentId !== null)
    .sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id,
    );

  return rows
    .filter((row) => row.parentId === null)
    .map((row) => ({
      ...view(row),
      replies: replies
        .filter(
          (reply) =>
            reply.parentId === row.id && !reply.deleted && !reply.removed,
        )
        .map(view),
    }))
    .filter((thread) => thread.body !== null || thread.replies.length > 0);
}
