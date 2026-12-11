import { and, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { finalVoteOpensAt } from "@/lib/lifecycle";

import { db } from "./index";
import {
  areas,
  homeAreas,
  proposalCosigners,
  proposals,
  subtextCosigners,
  subtexts,
  user,
} from "./schema";

/** Something to co-sign: a proposal, or a subtext of one. */
export type CosignTarget = { kind: "proposal" | "subtext"; id: number };

/** A proposal or subtext qualifies with co-signers from 1% of its area… */
export const COSIGN_SHARE = 0.01;
/** …and never with fewer than this. */
export const COSIGN_MINIMUM = 25;

const home = alias(areas, "home");

/** The co-signers needed, given how many people the area has. */
export function cosignThreshold(registeredPeople: number) {
  return Math.max(COSIGN_MINIMUM, Math.ceil(registeredPeople * COSIGN_SHARE));
}

/**
 * People registered in an area: a confirmed phone number and a home commune
 * inside it.
 */
export async function countRegisteredPeople(areaId: number) {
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

/** The co-signers table of each kind, and how it points to its target. */
const tables = {
  proposal: {
    table: proposalCosigners,
    target: proposalCosigners.proposalId,
    user: proposalCosigners.userId,
  },
  subtext: {
    table: subtextCosigners,
    target: subtextCosigners.subtextId,
    user: subtextCosigners.userId,
  },
} as const;

async function countCosigners({ kind, id }: CosignTarget) {
  const { table, target } = tables[kind];
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(table)
    .where(eq(target, id));
  return row?.count ?? 0;
}

/**
 * What co-signing depends on: the area, the author, whether co-signing is
 * open at `now`, and whether it already qualified.
 */
type Subject = {
  areaId: number;
  authorId: string;
  open: boolean;
  qualified: boolean;
};

async function getSubject(
  { kind, id }: CosignTarget,
  now: Date,
): Promise<Subject | null> {
  if (kind === "proposal") {
    const [proposal] = await db
      .select({
        areaId: proposals.areaId,
        authorId: proposals.authorId,
        status: proposals.status,
        endsAt: proposals.endsAt,
        qualifiedAt: proposals.qualifiedAt,
      })
      .from(proposals)
      .where(eq(proposals.id, id));
    if (!proposal || proposal.status === "draft") return null;
    return {
      areaId: proposal.areaId,
      authorId: proposal.authorId,
      // During framing, before the final vote would open.
      open:
        proposal.status === "framing" &&
        proposal.endsAt !== null &&
        now < finalVoteOpensAt(proposal.endsAt),
      qualified: proposal.qualifiedAt !== null,
    };
  }

  const [subtext] = await db
    .select({
      areaId: proposals.areaId,
      authorId: subtexts.authorId,
      status: proposals.status,
      endsAt: proposals.endsAt,
      qualifiedAt: subtexts.qualifiedAt,
    })
    .from(subtexts)
    .innerJoin(proposals, eq(proposals.id, subtexts.proposalId))
    .where(eq(subtexts.id, id));
  if (!subtext) return null;
  return {
    areaId: subtext.areaId,
    authorId: subtext.authorId,
    open: isCoWritingOpen(subtext, now),
    qualified: subtext.qualifiedAt !== null,
  };
}

/**
 * Whether a proposal takes subtexts and their co-signatures at `now`:
 * during co-writing, until its final vote opens.
 */
export function isCoWritingOpen(
  proposal: { status: string; endsAt: Date | null },
  now: Date,
) {
  return (
    proposal.status === "building" &&
    proposal.endsAt !== null &&
    now < finalVoteOpensAt(proposal.endsAt)
  );
}

/** Why someone can't co-sign, if they can't. */
export type CosignBlock =
  "signedOut" | "phone" | "author" | "notInArea" | "closed";

/** Why someone can't take part in an area: write or co-sign there. */
export type ParticipationBlock = Exclude<CosignBlock, "author" | "closed">;

export type CosignStatus = {
  count: number;
  threshold: number;
  qualified: boolean;
  /** Whether this person co-signed it. */
  cosigned: boolean;
  /** Set when this person can't co-sign (or withdraw) now. */
  blocked?: CosignBlock;
};

/** Co-signing progress, and what `userId` can do. */
export async function getCosignStatus(
  target: CosignTarget,
  userId: string | null,
  now = new Date(),
): Promise<CosignStatus | null> {
  const subject = await getSubject(target, now);
  if (!subject) return null;

  const [count, registered, person] = await Promise.all([
    countCosigners(target),
    countRegisteredPeople(subject.areaId),
    userId ? getPerson(userId, subject.areaId, target) : null,
  ]);

  return {
    count,
    threshold: cosignThreshold(registered),
    qualified: subject.qualified,
    cosigned: person?.cosigned ?? false,
    blocked:
      !subject.open || subject.qualified
        ? "closed"
        : userId === subject.authorId
          ? "author"
          : participationBlock(userId, person),
  };
}

/** Why `userId` can't take part in the area, if they can't. */
function participationBlock(
  userId: string | null,
  person: { phoneVerified: boolean; livesInArea: boolean } | null,
): ParticipationBlock | undefined {
  if (!userId || !person) return "signedOut";
  if (!person.phoneVerified) return "phone";
  if (!person.livesInArea) return "notInArea";
}

/** Whether `userId` can write a subtext or co-sign in `areaId`. */
export async function canTakePart(userId: string | null, areaId: number) {
  return participationBlock(
    userId,
    userId ? await getPerson(userId, areaId) : null,
  );
}

/** What the database knows about a person, for one area and target. */
async function getPerson(
  userId: string,
  areaId: number,
  target?: CosignTarget,
) {
  const cosigners = target && tables[target.kind];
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
    cosigners
      ? db
          .select({ userId: cosigners.user })
          .from(cosigners.table)
          .where(
            and(eq(cosigners.target, target.id), eq(cosigners.user, userId)),
          )
      : [],
  ]);
  if (!person) return null;
  return {
    phoneVerified: person.phoneVerified === true,
    livesInArea: inArea !== undefined,
    cosigned: cosignature !== undefined,
  };
}

export type CosignResult =
  | { ok: true; status: CosignStatus }
  | { ok: false; error: CosignBlock | "notFound" };

/**
 * Adds (or, with `withdraw`, removes) `userId`'s co-signature. When the
 * count reaches the threshold, the target qualifies for good: a proposal
 * then moves on to co-writing.
 */
export async function setCosigned(
  userId: string,
  target: CosignTarget,
  { withdraw = false, now = new Date() } = {},
): Promise<CosignResult> {
  const before = await getCosignStatus(target, userId, now);
  if (!before) return { ok: false, error: "notFound" };
  if (before.blocked) return { ok: false, error: before.blocked };

  const cosigners = tables[target.kind];
  if (withdraw) {
    await db
      .delete(cosigners.table)
      .where(and(eq(cosigners.target, target.id), eq(cosigners.user, userId)));
  } else {
    await (target.kind === "proposal"
      ? db
          .insert(proposalCosigners)
          .values({ proposalId: target.id, userId, createdAt: now })
          .onConflictDoNothing()
      : db
          .insert(subtextCosigners)
          .values({ subtextId: target.id, userId, createdAt: now })
          .onConflictDoNothing());
    if ((await countCosigners(target)) >= before.threshold) {
      await (target.kind === "proposal"
        ? db
            .update(proposals)
            .set({ qualifiedAt: now, status: "building", updatedAt: now })
            .where(
              and(eq(proposals.id, target.id), isNull(proposals.qualifiedAt)),
            )
        : db
            .update(subtexts)
            .set({ qualifiedAt: now })
            .where(
              and(eq(subtexts.id, target.id), isNull(subtexts.qualifiedAt)),
            ));
    }
  }

  const after = await getCosignStatus(target, userId, now);
  return { ok: true, status: after! };
}
