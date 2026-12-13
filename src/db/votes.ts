import { and, count, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  castBallot,
  type CastBy,
  getBallot,
  tally,
  withdrawDelegatedBallot,
} from "@/ballot-box/ballot-box";
import { finalVoteOpensAt } from "@/lib/lifecycle";
import {
  pointOutcomes,
  type SubtextOutcome,
  type Tally,
  VOTE_CHOICES,
  type VoteChoice,
} from "@/lib/votes";

import { canTakePart, type ParticipationBlock } from "./cosigning";
import { activeDelegators, endDelegation } from "./delegations";
import { db } from "./index";
import {
  areas,
  homeAreas,
  proposals,
  subtexts,
  voteParticipations,
} from "./schema";

/**
 * What is voted on: a proposal's final vote, or a subtext, which is voted
 * on during co-writing so the final vote is on a stable text.
 */
export type VoteTarget = { kind: "proposal" | "subtext"; id: number };

export const questionOf = ({ kind, id }: VoteTarget) => `${kind}:${id}`;

/**
 * Where a vote stands: not open yet, waiting for co-signers (a subtext),
 * open, or closed.
 */
export type VoteState = "notOpen" | "notQualified" | "open" | "closed";

type VoteWindow = {
  state: VoteState;
  areaId: number;
  proposalId: number;
  opensAt: Date;
  closesAt: Date;
};

/** When the target's vote opens and closes, and where it stands at `now`. */
async function getVoteWindow(
  target: VoteTarget,
  now: Date,
): Promise<VoteWindow | null> {
  const [row] = await db
    .select({
      proposalId: proposals.id,
      status: proposals.status,
      areaId: proposals.areaId,
      endsAt: proposals.endsAt,
      qualifiedAt: subtexts.qualifiedAt,
      subtextRemovedAt: subtexts.removedAt,
    })
    .from(proposals)
    .leftJoin(
      subtexts,
      target.kind === "subtext"
        ? and(eq(subtexts.id, target.id), eq(subtexts.proposalId, proposals.id))
        : eq(subtexts.id, -1),
    )
    .where(
      target.kind === "proposal"
        ? eq(proposals.id, target.id)
        : eq(proposals.id, subtexts.proposalId),
    );
  if (!row || row.status === "draft" || !row.endsAt) return null;
  // A subtext removed by a moderator is no longer voted on.
  if (target.kind === "subtext" && row.subtextRemovedAt) return null;
  const finalVote = finalVoteOpensAt(row.endsAt);
  const base = { areaId: row.areaId, proposalId: row.proposalId };

  if (target.kind === "proposal") {
    const state: VoteState =
      row.status === "voting" && now < row.endsAt
        ? "open"
        : row.status === "framing" || row.status === "building"
          ? "notOpen"
          : "closed";
    return { ...base, state, opensAt: finalVote, closesAt: row.endsAt };
  }

  // A subtext's vote runs from its qualification until the final vote.
  const coWriting = row.status === "building" && now < finalVote;
  const state: VoteState = !coWriting
    ? "closed"
    : row.qualifiedAt
      ? "open"
      : "notQualified";
  return {
    ...base,
    state,
    opensAt: row.qualifiedAt ?? finalVote,
    closesAt: finalVote,
  };
}

/** Why someone can't vote now. */
export type VoteBlock =
  ParticipationBlock | "notOpen" | "notQualified" | "closed" | "notFound";

/**
 * Whether `userId` can vote on the target now: while its vote is open, if
 * they live in the proposal's area and confirmed their phone number.
 */
export async function voteBlock(
  userId: string | null,
  target: VoteTarget,
  now = new Date(),
): Promise<VoteBlock | undefined> {
  const window = await getVoteWindow(target, now);
  if (!window) return "notFound";
  if (window.state !== "open") return window.state;
  return canTakePart(userId, window.areaId);
}

const home = alias(areas, "home");
const child = alias(areas, "child");

/**
 * The area just below `areaId` where `userId` lives, for the breakdown of
 * results: their région for a national vote. Null for a commune's vote.
 */
export async function subAreaOf(userId: string, areaId: number) {
  const [row] = await db
    .select({ id: child.id })
    .from(homeAreas)
    .innerJoin(home, eq(home.id, homeAreas.areaId))
    .innerJoin(areas, eq(areas.id, areaId))
    .innerJoin(
      child,
      sql`${home.path} <@ ${child.path} and nlevel(${child.path}) = nlevel(${areas.path}) + 1`,
    )
    .where(eq(homeAreas.userId, userId));
  return row?.id ?? null;
}

/** The day in Paris, as "2026-12-11". */
const parisDay = (date: Date) =>
  date.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

/**
 * Casts or changes `userId`'s vote. The ballot box gets the choice, and the
 * main database only that this person voted.
 */
export async function castVote(
  userId: string,
  target: VoteTarget,
  choice: VoteChoice,
  now = new Date(),
): Promise<
  | { ok: true; receipt: string; changed: boolean }
  | { ok: false; error: VoteBlock | "lostBallot" }
> {
  if (!VOTE_CHOICES.includes(choice)) throw new Error("Unknown choice");
  const blocked = await voteBlock(userId, target, now);
  if (blocked) return { ok: false, error: blocked };

  const question = questionOf(target);
  const [participation] = await db
    .select({ votedOn: voteParticipations.votedOn })
    .from(voteParticipations)
    .where(
      and(
        eq(voteParticipations.userId, userId),
        eq(voteParticipations.question, question),
      ),
    );
  // The ballot is cast first, so a recorded vote always has its ballot.
  // If it can't be found, BALLOT_KEY changed: a new ballot would count
  // this person twice.
  if (participation && !(await getBallot({ userId, question }))) {
    console.error("A recorded vote has no ballot: was BALLOT_KEY changed?");
    return { ok: false, error: "lostBallot" };
  }

  const window = await getVoteWindow(target, now);
  const { receipt, replaced } = await castBallot({
    userId,
    question,
    choice,
    subArea: window && (await subAreaOf(userId, window.areaId)),
  });
  await db
    .insert(voteParticipations)
    .values({ userId, question, votedOn: parisDay(now), byDelegate: false })
    // Their own vote replaces their delegate's.
    .onConflictDoUpdate({
      target: [voteParticipations.userId, voteParticipations.question],
      set: { byDelegate: false },
    });
  await castForDelegators(userId, target, choice, now);
  return { ok: true, receipt, changed: replaced };
}

/**
 * Votes, with the delegate's choice, for each person who delegated to them
 * and can vote on the target, unless that person voted themselves. No one
 * can delegate yet: this is ready for after the pilot.
 */
async function castForDelegators(
  delegateId: string,
  target: VoteTarget,
  choice: VoteChoice,
  now: Date,
) {
  const window = await getVoteWindow(target, now);
  if (!window || window.state !== "open") return;
  const question = questionOf(target);
  for (const delegatorId of await activeDelegators(delegateId)) {
    if (await canTakePart(delegatorId, window.areaId)) continue;
    const { written } = await castBallot({
      userId: delegatorId,
      question,
      choice,
      castBy: "delegate",
      subArea: await subAreaOf(delegatorId, window.areaId),
    });
    if (written) {
      await db
        .insert(voteParticipations)
        .values({
          userId: delegatorId,
          question,
          votedOn: parisDay(now),
          byDelegate: true,
        })
        .onConflictDoNothing();
    }
  }
}

/**
 * Takes back the votes a delegate cast for `delegatorId` on votes still
 * open, when the delegation ends. Votes already closed stay counted.
 */
export async function withdrawDelegatedVotes(
  delegatorId: string,
  now = new Date(),
) {
  const cast = await db
    .select({ question: voteParticipations.question })
    .from(voteParticipations)
    .where(
      and(
        eq(voteParticipations.userId, delegatorId),
        eq(voteParticipations.byDelegate, true),
      ),
    );
  for (const { question } of cast) {
    const [kind, id] = question.split(":");
    const window = await getVoteWindow(
      { kind: kind as VoteTarget["kind"], id: Number(id) },
      now,
    );
    if (window?.state !== "open") continue;
    await withdrawDelegatedBallot({ userId: delegatorId, question });
    await db
      .delete(voteParticipations)
      .where(
        and(
          eq(voteParticipations.userId, delegatorId),
          eq(voteParticipations.question, question),
          eq(voteParticipations.byDelegate, true),
        ),
      );
  }
}

/** How many people voted on the target: public at any time. */
export async function countVoters(target: VoteTarget) {
  const [row] = await db
    .select({ count: count() })
    .from(voteParticipations)
    .where(eq(voteParticipations.question, questionOf(target)));
  return row?.count ?? 0;
}

export type VoteStatus = {
  state: VoteState;
  proposalId: number;
  opensAt: Date;
  closesAt: Date;
  voters: number;
  /** The person's own current choice, for them alone. */
  myVote: VoteChoice | null;
  /** Whether they cast it, or their delegate did for them. */
  votedBy: CastBy | null;
  /** Why this person can't vote while it is open. */
  blocked?: ParticipationBlock;
};

/** Where the target's vote stands, and what `userId` can do. */
export async function getVoteStatus(
  target: VoteTarget,
  userId: string | null,
  now = new Date(),
): Promise<VoteStatus | null> {
  const window = await getVoteWindow(target, now);
  if (!window) return null;
  const [voters, ballot, blocked] = await Promise.all([
    countVoters(target),
    userId ? getBallot({ userId, question: questionOf(target) }) : null,
    window.state === "open"
      ? canTakePart(userId, window.areaId)
      : Promise.resolve(undefined),
  ]);
  return {
    state: window.state,
    proposalId: window.proposalId,
    opensAt: window.opensAt,
    closesAt: window.closesAt,
    voters,
    myVote: ballot?.choice ?? null,
    votedBy: ballot?.castBy ?? null,
    blocked,
  };
}

export type SubtextResult = { outcome: SubtextOutcome; tally: Tally };

/**
 * What became of each subtext put to the vote, once those votes closed
 * (when the final vote opens). Before that, nothing: counts stay secret
 * while people vote.
 */
export async function getSubtextResults(
  proposalId: number,
  now = new Date(),
): Promise<Map<number, SubtextResult>> {
  const [proposal] = await db
    .select({ status: proposals.status, endsAt: proposals.endsAt })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (
    !proposal?.endsAt ||
    !["voting", "result"].includes(proposal.status) ||
    now < finalVoteOpensAt(proposal.endsAt)
  ) {
    return new Map();
  }
  const voted = await db
    .select({ id: subtexts.id, pointId: subtexts.pointId })
    .from(subtexts)
    .where(
      and(
        eq(subtexts.proposalId, proposalId),
        isNotNull(subtexts.qualifiedAt),
        isNull(subtexts.removedAt),
      ),
    );
  const tallies = await Promise.all(
    voted.map(async (subtext) => ({
      ...subtext,
      tally: await tally(questionOf({ kind: "subtext", id: subtext.id })),
    })),
  );
  const results = new Map<number, SubtextResult>();
  for (const pointId of new Set(tallies.map((t) => t.pointId))) {
    const onPoint = tallies.filter((t) => t.pointId === pointId);
    for (const [id, outcome] of pointOutcomes(onPoint)) {
      results.set(id, {
        outcome,
        tally: onPoint.find((t) => t.id === id)!.tally,
      });
    }
  }
  return results;
}

/**
 * Ends `delegatorId`'s delegation and takes back the votes their delegate
 * cast for them on votes still open.
 */
export async function takeBackVote(delegatorId: string, now = new Date()) {
  const had = await endDelegation(delegatorId, now);
  if (had) await withdrawDelegatedVotes(delegatorId, now);
  return had;
}
