import { createHash, createHmac, randomInt } from "node:crypto";

import { and, asc, count, eq, or, sql } from "drizzle-orm";

import { ballotDb } from "./index";
import { ballots } from "./schema";

export type Choice = (typeof ballots.choice.enumValues)[number];
export const CHOICES = ballots.choice.enumValues;

/**
 * The secret ballot box. It takes a user id only to compute a pseudonym in
 * memory, and never stores or logs it.
 */

function ballotKey() {
  const key = process.env.BALLOT_KEY;
  if (!key || Buffer.from(key, "base64").length < 32) {
    throw new Error(
      "BALLOT_KEY must be at least 32 random bytes in base64: openssl rand -base64 32",
    );
  }
  return Buffer.from(key, "base64");
}

/** The voter's pseudonym for one question. */
function voterKey(userId: string, question: string) {
  return createHmac("sha256", ballotKey())
    .update(`${question}\n${userId}`)
    .digest("base64url");
}

/** Without letters that look alike: no I, L, O, 0 or 1. */
const RECEIPT_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A verification code like "K7QX-2MWP-9TZC". */
function newReceipt() {
  const characters = Array.from(
    { length: 12 },
    () => RECEIPT_ALPHABET[randomInt(RECEIPT_ALPHABET.length)],
  ).join("");
  return characters.match(/.{4}/g)!.join("-");
}

export function hashReceipt(receipt: string) {
  return createHash("sha256")
    .update(receipt.toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .digest("hex");
}

export type CastBy = (typeof ballots.castBy.enumValues)[number];

/**
 * Puts the voter's ballot in the box, or replaces it. Returns a new
 * verification code: the voter alone gets it, and can later check it is
 * among the codes published with the results.
 *
 * With `castBy: "delegate"`, the voter's delegate votes for them (after
 * the pilot). That never replaces a ballot the voter cast themselves:
 * `written` is then false.
 */
export async function castBallot({
  userId,
  question,
  choice,
  castBy = "self",
  subArea = null,
}: {
  userId: string;
  question: string;
  choice: Choice;
  castBy?: CastBy;
  /** See the ballots table. */
  subArea?: number | null;
}): Promise<{ receipt: string; replaced: boolean; written: boolean }> {
  const key = voterKey(userId, question);
  const receipt = newReceipt();
  const receiptHash = hashReceipt(receipt);
  const [existing] = await ballotDb
    .select({ question: ballots.question })
    .from(ballots)
    .where(and(eq(ballots.question, question), eq(ballots.voterKey, key)));
  const written = await ballotDb
    .insert(ballots)
    .values({ question, voterKey: key, choice, receiptHash, castBy, subArea })
    .onConflictDoUpdate({
      target: [ballots.question, ballots.voterKey],
      set: { choice, receiptHash, castBy, subArea },
      // The voter's own ballot always wins over their delegate's.
      setWhere: or(
        eq(ballots.castBy, "delegate"),
        sql`excluded.cast_by = 'self'`,
      ),
    })
    .returning({ question: ballots.question });
  return {
    receipt,
    replaced: existing !== undefined,
    written: written.length > 0,
  };
}

export type Ballot = { choice: Choice; castBy: CastBy };

/**
 * The voter's current ballot, for them alone, or null. When their delegate
 * cast it, its choice is how their delegate voted with their vote: that is
 * how people who delegated see their delegate's votes.
 */
export async function getBallot({
  userId,
  question,
}: {
  userId: string;
  question: string;
}): Promise<Ballot | null> {
  const [row] = await ballotDb
    .select({ choice: ballots.choice, castBy: ballots.castBy })
    .from(ballots)
    .where(
      and(
        eq(ballots.question, question),
        eq(ballots.voterKey, voterKey(userId, question)),
      ),
    );
  return row ?? null;
}

/**
 * Takes back a ballot the voter's delegate cast for them, when they end
 * the delegation while the vote is open. Their own ballot stays.
 */
export async function withdrawDelegatedBallot({
  userId,
  question,
}: {
  userId: string;
  question: string;
}) {
  const removed = await ballotDb
    .delete(ballots)
    .where(
      and(
        eq(ballots.question, question),
        eq(ballots.voterKey, voterKey(userId, question)),
        eq(ballots.castBy, "delegate"),
      ),
    )
    .returning({ question: ballots.question });
  return removed.length > 0;
}

/** How many ballots there are for each choice. Only once the vote is over. */
export async function tally(question: string): Promise<Record<Choice, number>> {
  const rows = await ballotDb
    .select({ choice: ballots.choice, count: count() })
    .from(ballots)
    .where(eq(ballots.question, question))
    .groupBy(ballots.choice);
  const totals = { for: 0, against: 0, abstain: 0 };
  for (const row of rows) totals[row.choice] = row.count;
  return totals;
}

/**
 * How many ballots there are for each choice in each sub-area (null when
 * unknown). Only once the vote is over.
 */
export async function tallyBySubArea(question: string) {
  const rows = await ballotDb
    .select({
      subArea: ballots.subArea,
      choice: ballots.choice,
      count: count(),
    })
    .from(ballots)
    .where(eq(ballots.question, question))
    .groupBy(ballots.subArea, ballots.choice);
  const totals = new Map<number | null, Record<Choice, number>>();
  for (const row of rows) {
    const area = totals.get(row.subArea) ?? { for: 0, against: 0, abstain: 0 };
    area[row.choice] = row.count;
    totals.set(row.subArea, area);
  }
  return totals;
}

/**
 * Erases where voters live from a question's ballots, once its results are
 * frozen, so it can't help match ballots to people later.
 */
export async function forgetSubAreas(question: string) {
  await ballotDb
    .update(ballots)
    .set({ subArea: null })
    .where(eq(ballots.question, question));
}

/**
 * The published list of verification code hashes, and one hash of the
 * whole set of ballots: anyone with the same ballots finds the same hash.
 * Neither says who chose what.
 */
export async function publishedBallots(question: string) {
  const rows = await ballotDb
    .select({ receiptHash: ballots.receiptHash, choice: ballots.choice })
    .from(ballots)
    .where(eq(ballots.question, question))
    .orderBy(asc(ballots.receiptHash));
  const setHash = createHash("sha256");
  for (const row of rows) setHash.update(`${row.receiptHash} ${row.choice}\n`);
  return {
    receiptHashes: rows.map((row) => row.receiptHash),
    setHash: setHash.digest("hex"),
  };
}
