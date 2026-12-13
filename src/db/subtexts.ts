import { and, asc, desc, eq, sql, isNull } from "drizzle-orm";

import type { SubtextInput } from "@/lib/subtext";

import {
  canTakePart,
  isCoWritingOpen,
  type ParticipationBlock,
} from "./cosigning";
import { db } from "./index";
import {
  proposalPoints,
  proposals,
  subtextCosigners,
  subtexts,
  user,
} from "./schema";

/** The proposal fields co-writing depends on. */
async function getParent(proposalId: number) {
  const [proposal] = await db
    .select({
      id: proposals.id,
      title: proposals.title,
      areaId: proposals.areaId,
      status: proposals.status,
      endsAt: proposals.endsAt,
    })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  return proposal && proposal.status !== "draft" ? proposal : null;
}

/** Why someone can't add a subtext to a proposal now, if they can't. */
export type SubtextBlock = ParticipationBlock | "closed" | "notFound";

/** Whether `userId` can add a subtext to the proposal at `now`. */
export async function subtextBlock(
  userId: string | null,
  proposalId: number,
  now = new Date(),
): Promise<SubtextBlock | undefined> {
  const proposal = await getParent(proposalId);
  if (!proposal) return "notFound";
  if (!isCoWritingOpen(proposal, now)) return "closed";
  return canTakePart(userId, proposal.areaId);
}

export type CreateSubtextResult =
  | { ok: true; id: number }
  | { ok: false; error: SubtextBlock | "pointNotFound" };

/** Adds a subtext, on an existing point of the proposal or a new one. */
export async function createSubtext(
  userId: string,
  proposalId: number,
  subtext: SubtextInput,
  now = new Date(),
): Promise<CreateSubtextResult> {
  const blocked = await subtextBlock(userId, proposalId, now);
  if (blocked) return { ok: false, error: blocked };

  return db.transaction(async (tx) => {
    let pointId: number;
    if ("id" in subtext.point) {
      const [point] = await tx
        .select({ id: proposalPoints.id })
        .from(proposalPoints)
        .where(
          and(
            eq(proposalPoints.id, subtext.point.id),
            eq(proposalPoints.proposalId, proposalId),
          ),
        );
      if (!point) return { ok: false, error: "pointNotFound" } as const;
      pointId = point.id;
    } else {
      const [point] = await tx
        .insert(proposalPoints)
        .values({ proposalId, title: subtext.point.title, createdAt: now })
        .returning({ id: proposalPoints.id });
      pointId = point!.id;
    }

    const [created] = await tx
      .insert(subtexts)
      .values({
        proposalId,
        pointId,
        authorId: userId,
        body: subtext.body,
        purpose: subtext.purpose,
        createdAt: now,
      })
      .returning({ id: subtexts.id });
    return { ok: true, id: created!.id } as const;
  });
}

const cosigners = sql<number>`(
  select count(*)::int from ${subtextCosigners}
  where ${subtextCosigners.subtextId} = ${subtexts.id}
)`;

/** The points of a proposal, oldest first, each with its subtexts. */
export async function listPoints(proposalId: number) {
  const [points, rows] = await Promise.all([
    db
      .select({ id: proposalPoints.id, title: proposalPoints.title })
      .from(proposalPoints)
      .where(eq(proposalPoints.proposalId, proposalId))
      .orderBy(asc(proposalPoints.createdAt), asc(proposalPoints.id)),
    db
      .select({
        id: subtexts.id,
        pointId: subtexts.pointId,
        body: subtexts.body,
        authorName: user.name,
        qualified: sql<boolean>`${subtexts.qualifiedAt} is not null`,
        cosigners,
      })
      .from(subtexts)
      .innerJoin(user, eq(user.id, subtexts.authorId))
      .where(
        and(eq(subtexts.proposalId, proposalId), isNull(subtexts.removedAt)),
      )
      // Most co-signed first, then oldest first: never by author.
      .orderBy(desc(cosigners), asc(subtexts.createdAt), asc(subtexts.id)),
  ]);
  return points.map((point) => ({
    ...point,
    subtexts: rows.filter((row) => row.pointId === point.id),
  }));
}

/** One subtext, with what its page shows about its proposal and point. */
export async function getSubtext(proposalId: number, id: number) {
  const [row] = await db
    .select({
      id: subtexts.id,
      body: subtexts.body,
      purpose: subtexts.purpose,
      createdAt: subtexts.createdAt,
      authorName: user.name,
      pointTitle: proposalPoints.title,
      proposalId: proposals.id,
      proposalTitle: proposals.title,
      removedAt: subtexts.removedAt,
    })
    .from(subtexts)
    .innerJoin(user, eq(user.id, subtexts.authorId))
    .innerJoin(proposalPoints, eq(proposalPoints.id, subtexts.pointId))
    .innerJoin(proposals, eq(proposals.id, subtexts.proposalId))
    .where(and(eq(subtexts.id, id), eq(subtexts.proposalId, proposalId)));
  return row ?? null;
}

/** The proposal a new subtext is for, and its points, for the form. */
export async function getSubtextFormData(proposalId: number) {
  const proposal = await getParent(proposalId);
  if (!proposal) return null;
  const points = await db
    .select({ id: proposalPoints.id, title: proposalPoints.title })
    .from(proposalPoints)
    .where(eq(proposalPoints.proposalId, proposalId))
    .orderBy(asc(proposalPoints.createdAt), asc(proposalPoints.id));
  return { proposal, points };
}
