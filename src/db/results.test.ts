import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ballotDb } from "@/ballot-box/index";
import { ballots } from "@/ballot-box/schema";

import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { findReceipt, freezePendingResults, getResults } from "./results";
import { proposals, user } from "./schema";
import { seedAreas } from "./seed";
import { castVote, questionOf } from "./votes";

describe.skipIf(!process.env.DATABASE_URL || !process.env.BALLOT_DATABASE_URL)(
  "frozen results",
  () => {
    const parisians = Array.from({ length: 12 }, () => randomUUID());
    const nanterre = Array.from({ length: 10 }, () => randomUUID());
    const saintDenis = Array.from({ length: 2 }, () => randomUUID());
    const people = [...parisians, ...nanterre, ...saintDenis];
    let proposalId = 0;

    beforeAll(async () => {
      await seedAreas();
      await db.insert(user).values(
        people.map((id) => ({
          id,
          name: "",
          email: `${id}@exemple.fr`,
          emailVerified: true,
          phoneNumberVerified: true,
        })),
      );
      for (const id of parisians) await setHomeArea(id, "75056");
      for (const id of nanterre) await setHomeArea(id, "92050");
      for (const id of saintDenis) await setHomeArea(id, "93066");
    }, 60_000);

    afterAll(async () => {
      await ballotDb
        .delete(ballots)
        .where(
          eq(
            ballots.question,
            questionOf({ kind: "proposal", id: proposalId }),
          ),
        );
      await db.delete(user).where(inArray(user.id, people));
    });

    it("freezes counts, turnout, the hash and a safe breakdown", async () => {
      const draft = await saveDraft(parisians[0]!, {
        title: "Des trains de nuit vers chaque département",
        purpose: "Relier toute l’Île-de-France la nuit.",
        body: "Faire rouler un train par heure toute la nuit.",
        area: "region:11",
        category: "mobility",
        durationDays: 30,
      });
      if (!draft.ok) throw new Error("not saved");
      proposalId = draft.id;
      await publishDraft(parisians[0]!, proposalId);
      await db
        .update(proposals)
        .set({
          status: "voting",
          qualifiedAt: new Date(),
          endsAt: new Date(Date.now() + 86_400_000),
        })
        .where(eq(proposals.id, proposalId));
      const target = { kind: "proposal" as const, id: proposalId };

      const receipts: string[] = [];
      for (const [index, id] of people.entries()) {
        const vote = await castVote(
          id,
          target,
          index % 3 === 0 ? "against" : "for",
        );
        if (vote.ok) receipts.push(vote.receipt);
      }
      expect(receipts).toHaveLength(24);

      // Not over yet: nothing to freeze.
      expect(
        await freezePendingResults(new Date(), { only: [proposalId] }),
      ).toEqual([]);
      await db
        .update(proposals)
        .set({ status: "result", endsAt: new Date(Date.now() - 1000) })
        .where(eq(proposals.id, proposalId));
      expect(
        await freezePendingResults(new Date(), { only: [proposalId] }),
      ).toEqual([proposalId]);
      expect(
        await freezePendingResults(new Date(), { only: [proposalId] }),
      ).toEqual([]);

      const results = await getResults(proposalId);
      expect(results?.final).toMatchObject({
        tally: { for: 16, against: 8, abstain: 0 },
        outcome: "adopted",
      });
      expect(results!.final.eligible).toBeGreaterThanOrEqual(24);
      expect(results!.final.setHash).toMatch(/^[0-9a-f]{64}$/);
      expect(results!.final.receiptHashes).toHaveLength(24);
      // Seine-Saint-Denis has 2 voters: Hauts-de-Seine joins it, so neither
      // can be found by subtraction.
      expect(results!.final.breakdown).toEqual({
        areas: [
          expect.objectContaining({
            name: "Paris",
            tally: { for: 8, against: 4, abstain: 0 },
          }),
        ],
        others: { for: 8, against: 4, abstain: 0 },
      });

      // Where voters live is gone from the ballot box.
      const left = await ballotDb
        .select({ subArea: ballots.subArea })
        .from(ballots)
        .where(eq(ballots.question, questionOf(target)));
      expect(left.every((row) => row.subArea === null)).toBe(true);

      expect(await findReceipt(proposalId, receipts[5]!.toLowerCase())).toBe(
        questionOf(target),
      );
      expect(await findReceipt(proposalId, "AAAA-BBBB-CCCC")).toBeNull();
    });
  },
);
