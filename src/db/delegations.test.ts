import { randomUUID } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getBallot } from "@/ballot-box/ballot-box";
import { ballotDb } from "@/ballot-box/index";
import { ballots } from "@/ballot-box/schema";

import {
  activeDelegators,
  endDelegation,
  startDelegation,
} from "./delegations";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { proposals, user, voteParticipations } from "./schema";
import { seedAreas } from "./seed";
import {
  castVote,
  getVoteStatus,
  questionOf,
  takeBackVote,
  type VoteTarget,
} from "./votes";

describe.skipIf(!process.env.DATABASE_URL || !process.env.BALLOT_DATABASE_URL)(
  "delegation",
  () => {
    const people = Array.from({ length: 14 }, () => randomUUID());
    const [ana, ben, chloe, dan, eve, fred, lyonnais, ...others] = people as [
      string,
      ...string[],
    ] as string[];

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
    }, 60_000);

    afterAll(async () => {
      await db.delete(user).where(inArray(user.id, people));
    });

    it("enforces the rules in the database", async () => {
      expect(await startDelegation(ana!, ana!)).toEqual({
        ok: false,
        error: "self",
      });
      expect(await startDelegation(ana!, ben!)).toEqual({ ok: true });
      expect(await startDelegation(ana!, chloe!)).toEqual({
        ok: false,
        error: "already",
      });
      // Ben carries Ana's vote: he can't pass it on.
      expect(await startDelegation(ben!, chloe!)).toEqual({
        ok: false,
        error: "passingOn",
      });
      // Ana delegated: she can't carry votes.
      expect(await startDelegation(chloe!, ana!)).toEqual({
        ok: false,
        error: "passingOn",
      });

      // At most 10 votes carried, besides one's own.
      for (const id of others.slice(0, 7)) {
        expect(await startDelegation(id, ben!)).toEqual({ ok: true });
      }
      expect(await startDelegation(chloe!, ben!)).toEqual({ ok: true });
      expect(await startDelegation(dan!, ben!)).toEqual({ ok: true });
      expect(await activeDelegators(ben!)).toHaveLength(10);
      expect(await startDelegation(eve!, ben!)).toEqual({
        ok: false,
        error: "full",
      });
      expect(await endDelegation(dan!)).toBe(true);
      expect(await startDelegation(eve!, ben!)).toEqual({ ok: true });

      // Clear the way for the next test.
      for (const id of people) await endDelegation(id);
    });

    it("lets the delegate vote for others, never over their own vote", async () => {
      for (const id of [ben!, eve!, fred!]) await setHomeArea(id, "75056");
      await setHomeArea(lyonnais!, "69123");
      const draft = await saveDraft(ben!, {
        title: "Des fontaines à eau dans chaque école",
        purpose: "Que tous les élèves puissent boire de l’eau fraîche.",
        body: "Installer une fontaine à eau potable dans chaque école.",
        area: "commune:75056",
        category: "education",
        durationDays: 30,
      });
      if (!draft.ok) throw new Error("not saved");
      await publishDraft(ben!, draft.id);
      await db
        .update(proposals)
        .set({
          status: "voting",
          qualifiedAt: new Date(),
          endsAt: new Date(Date.now() + 3 * 86_400_000),
        })
        .where(eq(proposals.id, draft.id));
      const target: VoteTarget = { kind: "proposal", id: draft.id };
      const question = questionOf(target);

      for (const id of [eve!, fred!, lyonnais!])
        await startDelegation(id, ben!);
      // Fred votes himself first.
      await castVote(fred!, target, "against");
      await castVote(ben!, target, "for");

      expect(await getVoteStatus(target, eve!)).toMatchObject({
        myVote: "for",
        votedBy: "delegate",
        voters: 3,
      });
      expect(await getBallot({ userId: fred!, question })).toEqual({
        choice: "against",
        castBy: "self",
      });
      // Lyon isn't in the proposal's area.
      expect(await getBallot({ userId: lyonnais!, question })).toBeNull();

      // Ben changes his vote: so do the ones he carries.
      await castVote(ben!, target, "abstain");
      expect((await getBallot({ userId: eve!, question }))?.choice).toBe(
        "abstain",
      );
      expect((await getBallot({ userId: fred!, question }))?.choice).toBe(
        "against",
      );

      // Eve takes her vote back: Ben's vote for her is withdrawn.
      expect(await takeBackVote(eve!)).toBe(true);
      expect(await getBallot({ userId: eve!, question })).toBeNull();
      expect(
        await db
          .select()
          .from(voteParticipations)
          .where(
            and(
              eq(voteParticipations.userId, eve!),
              eq(voteParticipations.question, question),
            ),
          ),
      ).toEqual([]);
      expect((await getVoteStatus(target, null))?.voters).toBe(2);

      await ballotDb.delete(ballots).where(eq(ballots.question, question));
    });
  },
);
