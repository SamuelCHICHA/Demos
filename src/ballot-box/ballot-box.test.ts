import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import {
  castBallot,
  getBallot,
  hashReceipt,
  publishedBallots,
  tally,
} from "./ballot-box";
import { ballotDb } from "./index";
import { ballots } from "./schema";

describe.skipIf(!process.env.BALLOT_DATABASE_URL)("ballot box", () => {
  // Questions of their own, so other data is left alone.
  const question = `test:${randomUUID()}`;
  const other = `test:${randomUUID()}`;
  const [ana, ben, chloe] = [randomUUID(), randomUUID(), randomUUID()];

  afterAll(async () => {
    await ballotDb.delete(ballots).where(eq(ballots.question, question));
    await ballotDb.delete(ballots).where(eq(ballots.question, other));
  });

  it("keeps one ballot per voter, which they can change", async () => {
    const first = await castBallot({ userId: ana, question, choice: "for" });
    expect(first.replaced).toBe(false);
    expect(first.receipt).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    await castBallot({ userId: ben, question, choice: "against" });
    await castBallot({ userId: chloe, question, choice: "abstain" });

    const changed = await castBallot({
      userId: ana,
      question,
      choice: "against",
    });
    expect(changed.replaced).toBe(true);
    expect(changed.receipt).not.toBe(first.receipt);
    expect(await getBallot({ userId: ana, question })).toBe("against");
    expect(await getBallot({ userId: ana, question: other })).toBeNull();
    expect(await tally(question)).toEqual({ for: 0, against: 2, abstain: 1 });

    // Only the latest code is published.
    const published = await publishedBallots(question);
    expect(published.receiptHashes).toContain(hashReceipt(changed.receipt));
    expect(published.receiptHashes).not.toContain(hashReceipt(first.receipt));
    expect(published.receiptHashes).toHaveLength(3);
    expect(
      hashReceipt(changed.receipt.toLowerCase().replaceAll("-", " ")),
    ).toBe(hashReceipt(changed.receipt));
  });

  it("stores no user id, and a different pseudonym for each question", async () => {
    await castBallot({ userId: ana, question: other, choice: "for" });
    const rows = await ballotDb
      .select()
      .from(ballots)
      .where(eq(ballots.question, question));
    const stored = JSON.stringify(rows);
    for (const id of [ana, ben, chloe]) expect(stored).not.toContain(id);

    const [anaHere] = await ballotDb
      .select({ voterKey: ballots.voterKey })
      .from(ballots)
      .where(eq(ballots.question, other));
    expect(rows.map((row) => row.voterKey)).not.toContain(anaHere!.voterKey);
  });

  it("publishes the same set hash for the same ballots", async () => {
    const before = await publishedBallots(question);
    expect(await publishedBallots(question)).toEqual(before);
    await castBallot({ userId: ben, question, choice: "for" });
    expect((await publishedBallots(question)).setHash).not.toBe(before.setHash);
  });
});
