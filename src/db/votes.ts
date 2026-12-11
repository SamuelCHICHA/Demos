import { and, count, eq } from "drizzle-orm";

import {
  castBallot,
  type Choice,
  CHOICES,
  getBallot,
} from "@/ballot-box/ballot-box";

import { canTakePart, type ParticipationBlock } from "./cosigning";
import { db } from "./index";
import { proposals, voteParticipations } from "./schema";

export { CHOICES, type Choice };

/** What a vote is on: for now, the final vote on a proposal. */
export const proposalQuestion = (proposalId: number) =>
  `proposal:${proposalId}`;

/** Why someone can't vote now. */
export type VoteBlock = ParticipationBlock | "notOpen" | "closed" | "notFound";

/**
 * Whether `userId` can vote on the proposal: during its final vote, if they
 * live in its area and confirmed their phone number.
 */
export async function voteBlock(
  userId: string | null,
  proposalId: number,
  now = new Date(),
): Promise<VoteBlock | undefined> {
  const [proposal] = await db
    .select({
      status: proposals.status,
      areaId: proposals.areaId,
      endsAt: proposals.endsAt,
    })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (!proposal || proposal.status === "draft" || !proposal.endsAt) {
    return "notFound";
  }
  if (proposal.status === "result" || proposal.status === "closed") {
    return "closed";
  }
  if (proposal.status !== "voting") return "notOpen";
  if (proposal.endsAt <= now) return "closed";
  return canTakePart(userId, proposal.areaId);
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
  proposalId: number,
  choice: Choice,
  now = new Date(),
): Promise<
  | { ok: true; receipt: string; changed: boolean }
  | { ok: false; error: VoteBlock | "lostBallot" }
> {
  if (!CHOICES.includes(choice)) throw new Error("Unknown choice");
  const blocked = await voteBlock(userId, proposalId, now);
  if (blocked) return { ok: false, error: blocked };

  const question = proposalQuestion(proposalId);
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

  const { receipt, replaced } = await castBallot({ userId, question, choice });
  await db
    .insert(voteParticipations)
    .values({ userId, question, votedOn: parisDay(now) })
    .onConflictDoNothing();
  return { ok: true, receipt, changed: replaced };
}

/** The person's own current vote on the proposal, or null. */
export async function getMyVote(userId: string, proposalId: number) {
  return getBallot({ userId, question: proposalQuestion(proposalId) });
}

/** How many people voted on the proposal: public at any time. */
export async function countVoters(proposalId: number) {
  const [row] = await db
    .select({ count: count() })
    .from(voteParticipations)
    .where(eq(voteParticipations.question, proposalQuestion(proposalId)));
  return row?.count ?? 0;
}
