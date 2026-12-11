import { and, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { finalVoteOpensAt } from "@/lib/lifecycle";

import { db } from "./index";
import { areas, homeAreas, proposalCosigners, proposals, user } from "./schema";

/** A proposal qualifies with co-signers from 1% of the people of its area… */
export const COSIGN_SHARE = 0.01;
/** …and never with fewer than this. */
export const COSIGN_MINIMUM = 25;

const home = alias(areas, "home");

/** The co-signers a proposal needs, given how many people its area has. */
export function cosignThreshold(registeredPeople: number) {
  return Math.max(COSIGN_MINIMUM, Math.ceil(registeredPeople * COSIGN_SHARE));
}

/**
 * People registered in an area: a confirmed phone number and a home commune
 * inside it.
 */
async function countRegisteredPeople(areaId: number) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(homeAreas)
    .innerJoin(user, eq(user.id, homeAreas.userId))
    .innerJoin(home, eq(home.id, homeAreas.areaId))
    .innerJoin(areas, eq(areas.id, areaId))
    .where(
      and(
        eq(user.phoneNumberVerified, true),
        sql`${home.path} <@ ${areas.path}`,
      ),
    );
  return row?.count ?? 0;
}

async function countCosigners(proposalId: number) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(proposalCosigners)
    .where(eq(proposalCosigners.proposalId, proposalId));
  return row?.count ?? 0;
}

/** Why someone can't co-sign a proposal, if they can't. */
export type CosignBlock =
  "signedOut" | "phone" | "author" | "notInArea" | "closed";

export type CosignStatus = {
  count: number;
  threshold: number;
  qualified: boolean;
  /** Whether this person co-signed it. */
  cosigned: boolean;
  /** Set when this person can't co-sign (or withdraw) now. */
  blocked?: CosignBlock;
};

/** The proposal's co-signing progress, and what `userId` can do. */
export async function getCosignStatus(
  proposalId: number,
  userId: string | null,
  now = new Date(),
): Promise<CosignStatus | null> {
  const [proposal] = await db
    .select({
      areaId: proposals.areaId,
      authorId: proposals.authorId,
      status: proposals.status,
      endsAt: proposals.endsAt,
      qualifiedAt: proposals.qualifiedAt,
    })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (!proposal || proposal.status === "draft") return null;

  const [count, registered, person] = await Promise.all([
    countCosigners(proposalId),
    countRegisteredPeople(proposal.areaId),
    userId ? getPerson(userId, proposal.areaId, proposalId) : null,
  ]);

  return {
    count,
    threshold: cosignThreshold(registered),
    qualified: proposal.qualifiedAt !== null,
    cosigned: person?.cosigned ?? false,
    blocked: blockFor(proposal, person, userId, now),
  };
}

/** What the database knows about a person, for co-signing one proposal. */
async function getPerson(userId: string, areaId: number, proposalId: number) {
  const [[person], [inArea], [cosignature]] = await Promise.all([
    db
      .select({ phoneVerified: user.phoneNumberVerified })
      .from(user)
      .where(eq(user.id, userId)),
    db
      .select({ userId: homeAreas.userId })
      .from(homeAreas)
      .innerJoin(home, eq(home.id, homeAreas.areaId))
      .innerJoin(areas, eq(areas.id, areaId))
      .where(
        and(eq(homeAreas.userId, userId), sql`${home.path} <@ ${areas.path}`),
      ),
    db
      .select({ userId: proposalCosigners.userId })
      .from(proposalCosigners)
      .where(
        and(
          eq(proposalCosigners.proposalId, proposalId),
          eq(proposalCosigners.userId, userId),
        ),
      ),
  ]);
  if (!person) return null;
  return {
    phoneVerified: person.phoneVerified === true,
    livesInArea: inArea !== undefined,
    cosigned: cosignature !== undefined,
  };
}

function blockFor(
  proposal: {
    authorId: string;
    status: string;
    endsAt: Date | null;
    qualifiedAt: Date | null;
  },
  person: Awaited<ReturnType<typeof getPerson>> | null,
  userId: string | null,
  now: Date,
): CosignBlock | undefined {
  // Co-signing is only for the framing stage, before the final vote would
  // open, and stops once the proposal has qualified.
  if (
    proposal.status !== "framing" ||
    !proposal.endsAt ||
    finalVoteOpensAt(proposal.endsAt) <= now ||
    proposal.qualifiedAt
  ) {
    return "closed";
  }
  if (!userId || !person) return "signedOut";
  if (proposal.authorId === userId) return "author";
  if (!person.phoneVerified) return "phone";
  if (!person.livesInArea) return "notInArea";
}

export type CosignResult =
  | { ok: true; status: CosignStatus }
  | { ok: false; error: CosignBlock | "notFound" };

/**
 * Adds (or, with `withdraw`, removes) `userId`'s co-signature. When the
 * count reaches the threshold, the proposal qualifies for good and moves on
 * to building.
 */
export async function setCosigned(
  userId: string,
  proposalId: number,
  { withdraw = false, now = new Date() } = {},
): Promise<CosignResult> {
  const before = await getCosignStatus(proposalId, userId, now);
  if (!before) return { ok: false, error: "notFound" };
  if (before.blocked) return { ok: false, error: before.blocked };

  if (withdraw) {
    await db
      .delete(proposalCosigners)
      .where(
        and(
          eq(proposalCosigners.proposalId, proposalId),
          eq(proposalCosigners.userId, userId),
        ),
      );
  } else {
    await db
      .insert(proposalCosigners)
      .values({ proposalId, userId, createdAt: now })
      .onConflictDoNothing();
    if ((await countCosigners(proposalId)) >= before.threshold) {
      await db
        .update(proposals)
        .set({ qualifiedAt: now, status: "building", updatedAt: now })
        .where(
          and(eq(proposals.id, proposalId), isNull(proposals.qualifiedAt)),
        );
    }
  }

  const after = await getCosignStatus(proposalId, userId, now);
  return { ok: true, status: after! };
}
