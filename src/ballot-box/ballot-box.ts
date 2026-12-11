import { createHash, createHmac, randomInt } from "node:crypto";

import { and, asc, count, eq } from "drizzle-orm";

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

/**
 * Puts the voter's ballot in the box, or replaces it. Returns a new
 * verification code: the voter alone gets it, and can later check it is
 * among the codes published with the results.
 */
export async function castBallot({
  userId,
  question,
  choice,
}: {
  userId: string;
  question: string;
  choice: Choice;
}): Promise<{ receipt: string; replaced: boolean }> {
  const key = voterKey(userId, question);
  const receipt = newReceipt();
  const receiptHash = hashReceipt(receipt);
  const [existing] = await ballotDb
    .select({ question: ballots.question })
    .from(ballots)
    .where(and(eq(ballots.question, question), eq(ballots.voterKey, key)));
  await ballotDb
    .insert(ballots)
    .values({ question, voterKey: key, choice, receiptHash })
    .onConflictDoUpdate({
      target: [ballots.question, ballots.voterKey],
      set: { choice, receiptHash },
    });
  return { receipt, replaced: existing !== undefined };
}

/** The voter's current choice, for them alone, or null. */
export async function getBallot({
  userId,
  question,
}: {
  userId: string;
  question: string;
}): Promise<Choice | null> {
  const [row] = await ballotDb
    .select({ choice: ballots.choice })
    .from(ballots)
    .where(
      and(
        eq(ballots.question, question),
        eq(ballots.voterKey, voterKey(userId, question)),
      ),
    );
  return row?.choice ?? null;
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
