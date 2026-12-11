import { and, eq, isNull } from "drizzle-orm";

import { db } from "./index";
import { delegations } from "./schema";

/**
 * Vote delegation, ready for after the pilot: no page lets anyone delegate
 * yet. The database enforces the rules (see the delegations table).
 */

export type DelegationError = "self" | "full" | "passingOn" | "already";

/** Database constraint names, and what they mean for people. */
const errors: Record<string, DelegationError> = {
  delegations_not_self: "self",
  delegations_at_most_10: "full",
  delegations_no_passing_on: "passingOn",
  delegations_one_active: "already",
};

/**
 * Hands `delegatorId`'s vote to `delegateId`. They must have no delegation
 * already: end it first with takeBackVote, which also takes back the votes
 * cast for them.
 */
export async function startDelegation(
  delegatorId: string,
  delegateId: string,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; error: DelegationError }> {
  try {
    await db
      .insert(delegations)
      .values({ delegatorId, delegateId, startedAt: now });
    return { ok: true };
  } catch (error) {
    const constraint = (error as { cause?: { constraint_name?: string } }).cause
      ?.constraint_name;
    const known = constraint ? errors[constraint] : undefined;
    if (known) return { ok: false, error: known };
    throw error;
  }
}

/** Takes back `delegatorId`'s vote. Returns whether they had delegated. */
export async function endDelegation(delegatorId: string, now = new Date()) {
  const ended = await db
    .update(delegations)
    .set({ endedAt: now })
    .where(
      and(
        eq(delegations.delegatorId, delegatorId),
        isNull(delegations.endedAt),
      ),
    )
    .returning({ id: delegations.id });
  return ended.length > 0;
}

/** The people whose votes `delegateId` carries now. */
export async function activeDelegators(delegateId: string) {
  const rows = await db
    .select({ delegatorId: delegations.delegatorId })
    .from(delegations)
    .where(
      and(eq(delegations.delegateId, delegateId), isNull(delegations.endedAt)),
    );
  return rows.map((row) => row.delegatorId);
}
