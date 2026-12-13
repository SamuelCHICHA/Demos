import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import type { ArgumentInput, ArgumentSide } from "@/lib/arguments";
import type { CommentTarget } from "@/lib/comments";

import { type CommentBlock, commentBlock } from "./comments";
import { db } from "./index";
import { argumentUpvotes, proposalArguments, user } from "./schema";

/** Arguments take the same target as comments: a proposal or a subtext. */
export type ArgumentTarget = CommentTarget;

/**
 * Whether `userId` can add an argument, or find one convincing: the same
 * rules as the discussion.
 */
export const argumentBlock = commentBlock;
export type ArgumentBlock = CommentBlock;

const sameTarget = ({ proposalId, subtextId }: ArgumentTarget) =>
  and(
    eq(proposalArguments.proposalId, proposalId),
    subtextId === undefined
      ? isNull(proposalArguments.subtextId)
      : eq(proposalArguments.subtextId, subtextId),
  );

export async function addArgument(
  userId: string,
  target: ArgumentTarget,
  argument: ArgumentInput,
  now = new Date(),
): Promise<{ ok: true; id: number } | { ok: false; error: ArgumentBlock }> {
  const blocked = await argumentBlock(userId, target);
  if (blocked) return { ok: false, error: blocked };
  const [created] = await db
    .insert(proposalArguments)
    .values({
      proposalId: target.proposalId,
      subtextId: target.subtextId,
      authorId: userId,
      ...argument,
      createdAt: now,
    })
    .returning({ id: proposalArguments.id });
  return { ok: true, id: created!.id };
}

/** Replaces the sources of one of `userId`'s own arguments. */
export async function setArgumentSources(
  userId: string,
  id: number,
  sources: string[],
) {
  const updated = await db
    .update(proposalArguments)
    .set({ sources })
    .where(
      and(
        eq(proposalArguments.id, id),
        eq(proposalArguments.authorId, userId),
        isNull(proposalArguments.deletedAt),
      ),
    )
    .returning({ id: proposalArguments.id });
  return updated.length > 0;
}

/** Deletes one of `userId`'s own arguments. */
export async function deleteArgument(userId: string, id: number) {
  const deleted = await db
    .update(proposalArguments)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(proposalArguments.id, id),
        eq(proposalArguments.authorId, userId),
        isNull(proposalArguments.deletedAt),
      ),
    )
    .returning({ id: proposalArguments.id });
  return deleted.length > 0;
}

/**
 * Marks an argument as convincing for `userId`, or removes the mark with
 * `remove`. One can find convincing an argument for either side.
 */
export async function setArgumentUpvoted(
  userId: string,
  argumentId: number,
  { remove = false } = {},
): Promise<{ ok: true } | { ok: false; error: ArgumentBlock | "own" }> {
  const [argument] = await db
    .select({
      authorId: proposalArguments.authorId,
      proposalId: proposalArguments.proposalId,
    })
    .from(proposalArguments)
    .where(
      and(
        eq(proposalArguments.id, argumentId),
        isNull(proposalArguments.deletedAt),
      ),
    );
  if (!argument) return { ok: false, error: "notFound" };
  if (argument.authorId === userId) return { ok: false, error: "own" };
  const blocked = await argumentBlock(userId, {
    proposalId: argument.proposalId,
  });
  if (blocked) return { ok: false, error: blocked };

  if (remove) {
    await db
      .delete(argumentUpvotes)
      .where(
        and(
          eq(argumentUpvotes.argumentId, argumentId),
          eq(argumentUpvotes.userId, userId),
        ),
      );
  } else {
    await db
      .insert(argumentUpvotes)
      .values({ argumentId, userId })
      .onConflictDoNothing();
  }
  return { ok: true };
}

export type ArgumentView = {
  id: number;
  side: ArgumentSide;
  claim: string;
  body: string;
  sources: string[];
  authorName: string;
  upvotes: number;
  mine: boolean;
  upvoted: boolean;
};

/** The target's arguments on each side, most convincing first. */
export async function listArguments(
  target: ArgumentTarget,
  viewerId: string | null,
): Promise<Record<ArgumentSide, ArgumentView[]>> {
  const upvotes = sql<number>`(
    select count(*)::int from ${argumentUpvotes}
    where ${argumentUpvotes.argumentId} = ${proposalArguments.id}
  )`;
  const rows = await db
    .select({
      id: proposalArguments.id,
      side: proposalArguments.side,
      claim: proposalArguments.claim,
      body: proposalArguments.body,
      sources: proposalArguments.sources,
      authorId: proposalArguments.authorId,
      authorName: user.name,
      upvotes,
      upvoted: viewerId
        ? sql<boolean>`exists (
            select 1 from ${argumentUpvotes}
            where ${argumentUpvotes.argumentId} = ${proposalArguments.id}
              and ${argumentUpvotes.userId} = ${viewerId}
          )`
        : sql<boolean>`false`,
    })
    .from(proposalArguments)
    .innerJoin(user, eq(user.id, proposalArguments.authorId))
    .where(
      and(
        sameTarget(target),
        isNull(proposalArguments.deletedAt),
        isNull(proposalArguments.removedAt),
      ),
    )
    .orderBy(
      desc(upvotes),
      asc(proposalArguments.createdAt),
      asc(proposalArguments.id),
    );

  const views = rows.map(({ authorId, ...row }) => ({
    ...row,
    mine: authorId === viewerId,
  }));
  return {
    pro: views.filter((view) => view.side === "pro"),
    con: views.filter((view) => view.side === "con"),
  };
}
