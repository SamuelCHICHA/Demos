import { and, asc, count, desc, eq, gt, isNull, sql } from "drizzle-orm";

import {
  DEBATE_CHANNEL,
  DEBATE_LIMITS,
  type DebateInput,
  type DebateMessage,
  debateState,
} from "@/lib/debates";

import { commentBlock } from "./comments";
import { db } from "./index";
import { debateMessages, debates, proposals, user } from "./schema";

/** Stages where debates can be scheduled and held: until the result. */
const OPEN_STAGES = new Set(["framing", "building", "voting"]);

/** Why someone can't schedule a debate on a proposal now. */
export type ScheduleBlock =
  "signedOut" | "notAuthor" | "closed" | "notFound" | "tooMany";

/** The proposal a debate is about, with what scheduling needs. */
async function getProposal(proposalId: number) {
  const [proposal] = await db
    .select({
      id: proposals.id,
      title: proposals.title,
      status: proposals.status,
      authorId: proposals.authorId,
      endsAt: proposals.endsAt,
    })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (!proposal || proposal.status === "draft" || !proposal.endsAt) return null;
  return { ...proposal, endsAt: proposal.endsAt };
}

/**
 * Whether `userId` can schedule a debate on the proposal. For now only its
 * author can; moderators will too. A proposal has at most a few upcoming
 * debates at once.
 */
export async function scheduleBlock(
  userId: string | null,
  proposalId: number,
  now = new Date(),
): Promise<
  | { ok: true; proposal: NonNullable<Awaited<ReturnType<typeof getProposal>>> }
  | { ok: false; error: ScheduleBlock }
> {
  const proposal = await getProposal(proposalId);
  if (!proposal) return { ok: false, error: "notFound" };
  if (!OPEN_STAGES.has(proposal.status) || proposal.endsAt <= now) {
    return { ok: false, error: "closed" };
  }
  if (!userId) return { ok: false, error: "signedOut" };
  if (proposal.authorId !== userId) return { ok: false, error: "notAuthor" };
  const [upcoming] = await db
    .select({ count: count() })
    .from(debates)
    .where(
      and(
        eq(debates.proposalId, proposalId),
        isNull(debates.cancelledAt),
        gt(debates.endsAt, now),
      ),
    );
  if ((upcoming?.count ?? 0) >= DEBATE_LIMITS.upcoming) {
    return { ok: false, error: "tooMany" };
  }
  return { ok: true, proposal };
}

export async function scheduleDebate(
  userId: string,
  proposalId: number,
  debate: DebateInput,
  now = new Date(),
): Promise<{ ok: true; id: number } | { ok: false; error: ScheduleBlock }> {
  const allowed = await scheduleBlock(userId, proposalId, now);
  if (!allowed.ok) return allowed;
  const [created] = await db
    .insert(debates)
    .values({ proposalId, organizerId: userId, ...debate })
    .returning({ id: debates.id });
  return { ok: true, id: created!.id };
}

/** Cancels one of `userId`'s debates, if it hasn't started yet. */
export async function cancelDebate(
  userId: string,
  debateId: number,
  now = new Date(),
) {
  const cancelled = await db
    .update(debates)
    .set({ cancelledAt: now })
    .where(
      and(
        eq(debates.id, debateId),
        eq(debates.organizerId, userId),
        isNull(debates.cancelledAt),
        gt(debates.startsAt, now),
      ),
    )
    .returning({ id: debates.id });
  return cancelled.length > 0;
}

const debateColumns = {
  id: debates.id,
  proposalId: debates.proposalId,
  organizerId: debates.organizerId,
  topic: debates.topic,
  startsAt: debates.startsAt,
  endsAt: debates.endsAt,
  cancelledAt: debates.cancelledAt,
};

/** A proposal's debates: upcoming and live first, soonest first. */
export async function listDebates(proposalId: number, now = new Date()) {
  const rows = await db
    .select(debateColumns)
    .from(debates)
    .where(eq(debates.proposalId, proposalId))
    .orderBy(
      desc(
        sql`${debates.cancelledAt} is null and ${debates.endsAt} > ${now.toISOString()}::timestamptz`,
      ),
      asc(debates.startsAt),
      asc(debates.id),
    );
  return rows.map((row) => ({ ...row, state: debateState(row, now) }));
}

/** A debate with the proposal it is about, or null. */
export async function getDebate(debateId: number, proposalId?: number) {
  const [row] = await db
    .select({
      ...debateColumns,
      proposalTitle: proposals.title,
      proposalStatus: proposals.status,
    })
    .from(debates)
    .innerJoin(proposals, eq(proposals.id, debates.proposalId))
    .where(
      and(
        eq(debates.id, debateId),
        proposalId === undefined
          ? undefined
          : eq(debates.proposalId, proposalId),
      ),
    );
  return row ?? null;
}

/** Why someone can't write in a debate now. */
export type MessageBlock =
  "signedOut" | "phone" | "closed" | "notFound" | "notLive";

/**
 * Whether `userId` can write in the debate: anyone who can join the
 * discussion of the proposal, while the debate is live.
 */
export async function messageBlock(
  userId: string | null,
  debateId: number,
  now = new Date(),
): Promise<MessageBlock | undefined> {
  const debate = await getDebate(debateId);
  if (!debate) return "notFound";
  const blocked = await commentBlock(userId, { proposalId: debate.proposalId });
  if (blocked === "closed" || blocked === "notFound") return blocked;
  if (debateState(debate, now) !== "live") return "notLive";
  return blocked;
}

export type NewMessage = {
  body: string;
  image: {
    key: string;
    width: number;
    height: number;
    alt: string;
  } | null;
};

/** Saves a message and tells every live page about it. */
export async function postMessage(
  userId: string,
  debateId: number,
  message: NewMessage,
  now = new Date(),
): Promise<{ ok: true; id: number } | { ok: false; error: MessageBlock }> {
  const blocked = await messageBlock(userId, debateId, now);
  if (blocked) return { ok: false, error: blocked };
  const id = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(debateMessages)
      .values({
        debateId,
        authorId: userId,
        body: message.body,
        imageKey: message.image?.key,
        imageWidth: message.image?.width,
        imageHeight: message.image?.height,
        imageAlt: message.image?.alt,
      })
      .returning({ id: debateMessages.id });
    // Sent when the transaction commits.
    await tx.execute(
      sql`select pg_notify(${DEBATE_CHANNEL}, ${JSON.stringify({ debateId, id: created!.id })})`,
    );
    return created!.id;
  });
  return { ok: true, id };
}

/**
 * A debate's messages in order. With `after`, only the newer ones; without,
 * the latest `limit`.
 */
export async function listMessages(
  debateId: number,
  { after, limit = 300 }: { after?: number; limit?: number } = {},
): Promise<DebateMessage[]> {
  const rows = await db
    .select({
      id: debateMessages.id,
      authorName: user.name,
      body: debateMessages.body,
      imageKey: debateMessages.imageKey,
      imageWidth: debateMessages.imageWidth,
      imageHeight: debateMessages.imageHeight,
      imageAlt: debateMessages.imageAlt,
      createdAt: debateMessages.createdAt,
    })
    .from(debateMessages)
    .innerJoin(user, eq(user.id, debateMessages.authorId))
    .where(
      and(
        eq(debateMessages.debateId, debateId),
        isNull(debateMessages.removedAt),
        after === undefined ? undefined : gt(debateMessages.id, after),
      ),
    )
    .orderBy(
      after === undefined ? desc(debateMessages.id) : asc(debateMessages.id),
    )
    .limit(limit);
  if (after === undefined) rows.reverse();
  return rows.map((row) => ({
    id: row.id,
    authorName: row.authorName,
    body: row.body,
    image:
      row.imageKey && row.imageWidth && row.imageHeight
        ? {
            url: `/api/images/${row.imageKey}`,
            width: row.imageWidth,
            height: row.imageHeight,
            alt: row.imageAlt ?? "",
          }
        : null,
    createdAt: row.createdAt.toISOString(),
  }));
}
