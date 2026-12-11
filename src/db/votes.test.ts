import { randomUUID } from "node:crypto";

import { eq, inArray, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ballotDb } from "@/ballot-box/index";
import { ballots } from "@/ballot-box/schema";
import { finalVoteOpensAt } from "@/lib/lifecycle";

import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import {
  proposalPoints,
  proposals,
  subtexts,
  user,
  voteParticipations,
} from "./schema";
import { seedAreas } from "./seed";
import {
  castVote,
  getSubtextResults,
  getVoteStatus,
  questionOf,
  type VoteTarget,
  voteBlock,
} from "./votes";

describe.skipIf(!process.env.DATABASE_URL || !process.env.BALLOT_DATABASE_URL)(
  "votes",
  () => {
    // Five Parisians and one person from Lyon.
    const parisians = Array.from({ length: 5 }, () => randomUUID());
    const lyonnais = randomUUID();
    const everyone = [...parisians, lyonnais];
    const [author, ana, ben, chloe, dan] = parisians as [
      string,
      string,
      string,
      string,
      string,
    ];
    let proposalId: number;
    let endsAt: Date;
    let proposal: VoteTarget;
    const subtext: Record<"a" | "b" | "c" | "late", VoteTarget> = {} as never;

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
      for (const id of parisians) await setHomeArea(id, "75056");
      await setHomeArea(lyonnais, "69123");
      const draft = await saveDraft(author, {
        title: "Des toilettes publiques dans chaque parc",
        purpose: "Que chacun puisse profiter des parcs toute la journée.",
        body: "Installer des toilettes publiques gratuites dans chaque parc.",
        area: "commune:75056",
        category: "environment",
        durationDays: 30,
      });
      if (!draft.ok) throw new Error("not saved");
      proposalId = draft.id;
      proposal = { kind: "proposal", id: proposalId };
      await publishDraft(author, proposalId);
      const [row] = await db
        .update(proposals)
        .set({ status: "building", qualifiedAt: new Date() })
        .where(eq(proposals.id, proposalId))
        .returning({ endsAt: proposals.endsAt });
      endsAt = row!.endsAt!;

      // Two competing subtexts on one point, one on another, and one that
      // never gathered its co-signers.
      const [hours, cleaning] = await db
        .insert(proposalPoints)
        .values([
          { proposalId, title: "Horaires d’ouverture" },
          { proposalId, title: "Entretien des toilettes" },
        ])
        .returning({ id: proposalPoints.id });
      const make = (pointId: number, qualified: boolean) => ({
        proposalId,
        pointId,
        authorId: author,
        body: "Un texte d’amendement suffisamment long.",
        purpose: "Une explication suffisamment longue pour passer.",
        qualifiedAt: qualified ? new Date() : null,
      });
      const created = await db
        .insert(subtexts)
        .values([
          make(hours!.id, true),
          make(hours!.id, true),
          make(cleaning!.id, true),
          make(cleaning!.id, false),
        ])
        .returning({ id: subtexts.id });
      for (const [index, key] of (["a", "b", "c", "late"] as const).entries()) {
        subtext[key] = { kind: "subtext", id: created[index]!.id };
      }
    }, 60_000);

    afterAll(async () => {
      await ballotDb
        .delete(ballots)
        .where(
          inArray(ballots.question, [
            questionOf(proposal),
            ...Object.values(subtext).map(questionOf),
          ]),
        );
      await db.delete(user).where(inArray(user.id, everyone));
    });

    it("votes on subtexts during co-writing, for people of the area", async () => {
      expect(await voteBlock(ana, proposal)).toBe("notOpen");
      expect(await voteBlock(ana, subtext.late)).toBe("notQualified");
      expect(await voteBlock(null, subtext.a)).toBe("signedOut");
      expect(await voteBlock(lyonnais, subtext.a)).toBe("notInArea");
      expect(await voteBlock(ana, subtext.a)).toBeUndefined();

      // a: 3 for, 1 against. b: 3 for, 0 against. c: 1 for, 2 against.
      const votes: [string, VoteTarget, "for" | "against" | "abstain"][] = [
        [ana, subtext.a, "for"],
        [ben, subtext.a, "for"],
        [chloe, subtext.a, "for"],
        [dan, subtext.a, "against"],
        [ana, subtext.b, "for"],
        [ben, subtext.b, "for"],
        [chloe, subtext.b, "against"],
        [ana, subtext.c, "for"],
        [ben, subtext.c, "against"],
        [chloe, subtext.c, "against"],
      ];
      for (const [userId, target, choice] of votes) {
        expect((await castVote(userId, target, choice)).ok).toBe(true);
      }
      // Chloe changes her mind on b.
      expect(await castVote(chloe, subtext.b, "for")).toMatchObject({
        ok: true,
        changed: true,
      });

      expect(await getVoteStatus(subtext.b, chloe)).toMatchObject({
        state: "open",
        voters: 3,
        myVote: "for",
        closesAt: finalVoteOpensAt(endsAt),
      });
      // Counts stay secret while people vote.
      expect((await getSubtextResults(proposalId)).size).toBe(0);
    });

    it("closes subtext votes when the final vote opens", async () => {
      const finalVote = new Date(finalVoteOpensAt(endsAt).getTime() + 60_000);
      expect(await voteBlock(ana, subtext.a, finalVote)).toBe("closed");
      await db
        .update(proposals)
        .set({ status: "voting" })
        .where(eq(proposals.id, proposalId));

      const results = await getSubtextResults(proposalId, finalVote);
      expect(results.get(subtext.a.id)?.outcome).toBe("beaten");
      expect(results.get(subtext.b.id)).toEqual({
        outcome: "adopted",
        tally: { for: 3, against: 0, abstain: 0 },
      });
      expect(results.get(subtext.c.id)?.outcome).toBe("rejected");
      expect(results.has(subtext.late.id)).toBe(false);
    });

    it("holds the final vote in the last 7 days, and records only who voted", async () => {
      const during = new Date(endsAt.getTime() - 86_400_000);
      expect(await voteBlock(ana, proposal, during)).toBeUndefined();
      expect(await castVote(lyonnais, proposal, "for", during)).toEqual({
        ok: false,
        error: "notInArea",
      });
      expect((await castVote(ana, proposal, "for", during)).ok).toBe(true);
      expect(await getVoteStatus(proposal, ana, during)).toMatchObject({
        state: "open",
        voters: 1,
        myVote: "for",
      });

      const rows = await db
        .select()
        .from(voteParticipations)
        .where(like(voteParticipations.question, `proposal:${proposalId}`));
      expect(Object.keys(rows[0]!).sort()).toEqual([
        "byDelegate",
        "question",
        "userId",
        "votedOn",
      ]);

      expect(await voteBlock(ana, proposal, endsAt)).toBe("closed");
    });

    it("refuses a second ballot if the first one can't be found", async () => {
      // As if BALLOT_KEY had changed: the pseudonym no longer matches.
      await ballotDb
        .delete(ballots)
        .where(eq(ballots.question, questionOf(proposal)));
      expect(
        await castVote(
          ana,
          proposal,
          "against",
          new Date(endsAt.getTime() - 1000),
        ),
      ).toEqual({ ok: false, error: "lostBallot" });
    });
  },
);
