import { randomUUID } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ballotDb } from "@/ballot-box/index";
import { ballots } from "@/ballot-box/schema";

import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { proposals, user, voteParticipations } from "./schema";
import { seedAreas } from "./seed";
import {
  castVote,
  countVoters,
  getMyVote,
  proposalQuestion,
  voteBlock,
} from "./votes";

describe.skipIf(!process.env.DATABASE_URL || !process.env.BALLOT_DATABASE_URL)(
  "votes",
  () => {
    const parisian = randomUUID();
    const lyonnais = randomUUID();
    const everyone = [parisian, lyonnais];
    let proposalId: number;

    beforeAll(async () => {
      await seedAreas();
      await db.insert(user).values(
        everyone.map((id) => ({
          id,
          name: "",
          email: `${id}@exemple.fr`,
          emailVerified: true,
          phoneNumberVerified: true,
        })),
      );
      await setHomeArea(parisian, "75056");
      await setHomeArea(lyonnais, "69123");
      const draft = await saveDraft(parisian, {
        title: "Des toilettes publiques dans chaque parc",
        purpose: "Que chacun puisse profiter des parcs toute la journée.",
        body: "Installer des toilettes publiques gratuites dans chaque parc.",
        area: "commune:75056",
        category: "environment",
        durationDays: 30,
      });
      if (!draft.ok) throw new Error("not saved");
      proposalId = draft.id;
      await publishDraft(parisian, proposalId);
    }, 60_000);

    afterAll(async () => {
      await ballotDb
        .delete(ballots)
        .where(eq(ballots.question, proposalQuestion(proposalId)));
      await db.delete(user).where(inArray(user.id, everyone));
    });

    it("opens with the final vote, for people of the area", async () => {
      expect(await voteBlock(parisian, proposalId)).toBe("notOpen");
      await db
        .update(proposals)
        .set({ status: "voting" })
        .where(eq(proposals.id, proposalId));
      expect(await voteBlock(null, proposalId)).toBe("signedOut");
      expect(await voteBlock(lyonnais, proposalId)).toBe("notInArea");
      expect(await voteBlock(parisian, proposalId)).toBeUndefined();
      expect(await castVote(lyonnais, proposalId, "for")).toEqual({
        ok: false,
        error: "notInArea",
      });
    });

    it("records that someone voted, never how", async () => {
      const vote = await castVote(parisian, proposalId, "for");
      if (!vote.ok) throw new Error(vote.error);
      expect(vote.changed).toBe(false);
      expect(await getMyVote(parisian, proposalId)).toBe("for");

      const changed = await castVote(parisian, proposalId, "abstain");
      expect(changed).toMatchObject({ ok: true, changed: true });
      expect(await getMyVote(parisian, proposalId)).toBe("abstain");
      expect(await countVoters(proposalId)).toBe(1);

      const [participation] = await db
        .select()
        .from(voteParticipations)
        .where(eq(voteParticipations.userId, parisian));
      expect(Object.keys(participation!).sort()).toEqual([
        "question",
        "userId",
        "votedOn",
      ]);
      expect(participation!.votedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("refuses a second ballot if the first one can't be found", async () => {
      // As if BALLOT_KEY had changed: the pseudonym no longer matches.
      await ballotDb
        .delete(ballots)
        .where(and(eq(ballots.question, proposalQuestion(proposalId))));
      expect(await castVote(parisian, proposalId, "for")).toEqual({
        ok: false,
        error: "lostBallot",
      });
    });

    it("closes at the end", async () => {
      expect(
        await voteBlock(
          parisian,
          proposalId,
          new Date(Date.now() + 365 * 86_400_000),
        ),
      ).toBe("closed");
      await db
        .update(proposals)
        .set({ status: "result" })
        .where(eq(proposals.id, proposalId));
      expect(await voteBlock(parisian, proposalId)).toBe("closed");
    });
  },
);
