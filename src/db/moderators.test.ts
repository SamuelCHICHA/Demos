import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { decide, listQueue, reportContent } from "./moderation";
import {
  appealsToJudge,
  applicableAreas,
  applyToModerate,
  callRemovalVote,
  castRemovalBallot,
  closeDueRemovalVotes,
  contestDecision,
  decideApplication,
  getDecision,
  listPendingApplications,
  moderatorStatus,
  setStatement,
  voteOnAppeal,
} from "./moderators";
import { publishDraft, saveDraft } from "./proposals";
import {
  appealPanelists,
  appeals,
  comments,
  moderators,
  proposals,
  user,
} from "./schema";
import { seedAreas, seedRulebook } from "./seed";

describe.skipIf(!process.env.DATABASE_URL)("moderators", () => {
  const ids = Array.from({ length: 9 }, () => randomUUID());
  const [author, reporter, first, ...others] = ids as [
    string,
    string,
    string,
    ...string[],
  ];
  let proposalId = 0;
  let commentId = 0;

  beforeAll(async () => {
    await seedRulebook();
    await seedAreas();
    await db.insert(user).values(
      ids.map((id) => ({
        id,
        name: "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
        phoneNumberVerified: true,
      })),
    );
    // Everyone lives in Paris.
    for (const id of ids) await setHomeArea(id, "75056");
    const draft = await saveDraft(author, {
      title: "Des jardins partagés sur les toits",
      purpose: "Cultiver en ville.",
      body: "Ouvrir les toits des bâtiments publics aux jardins partagés.",
      area: "commune:75056",
      category: "environment",
      durationDays: 30,
    });
    if (!draft.ok) throw new Error("not saved");
    proposalId = draft.id;
    await publishDraft(author, proposalId);
    const [comment] = await db
      .insert(comments)
      .values({
        proposalId,
        authorId: author,
        body: "Je ne suis pas d’accord.",
      })
      .returning({ id: comments.id });
    commentId = comment!.id;
  }, 60_000);

  afterAll(async () => {
    await db.delete(proposals).where(eq(proposals.id, proposalId));
    const roles = await db
      .select({ id: moderators.id })
      .from(moderators)
      .where(inArray(moderators.userId, ids));
    if (roles.length) {
      const { appealPanelists, removalBallots, removalVotes } =
        await import("./schema");
      const roleIds = roles.map((role) => role.id);
      await db
        .delete(removalBallots)
        .where(inArray(removalBallots.moderatorId, roleIds));
      await db
        .delete(removalVotes)
        .where(inArray(removalVotes.moderatorId, roleIds));
      await db
        .delete(appealPanelists)
        .where(inArray(appealPanelists.moderatorId, roleIds));
      await db.delete(moderators).where(inArray(moderators.id, roleIds));
    }
    await db.delete(user).where(inArray(user.id, ids));
  });

  it("takes applications the team approves", async () => {
    const paris = (await applicableAreas(first)).find(
      (a) => a.level === "commune",
    )!;
    const apply = (userId: string) =>
      applyToModerate(userId, {
        areaId: paris.id,
        motivation: "J’habite Paris depuis vingt ans et je veux aider.",
        acceptedRulebook: true,
      });
    expect(
      await applyToModerate(first, {
        areaId: paris.id,
        motivation: "Trop court",
        acceptedRulebook: true,
      }),
    ).toEqual({ ok: false, error: "motivation" });
    expect(
      await applyToModerate(first, {
        areaId: 999_999_999,
        motivation: "J’habite Paris depuis vingt ans et je veux aider.",
        acceptedRulebook: true,
      }),
    ).toEqual({ ok: false, error: "area" });
    for (const id of [first, ...others])
      expect(await apply(id)).toEqual({ ok: true });
    expect(await apply(first)).toEqual({ ok: false, error: "pending" });
    expect((await moderatorStatus(first)).pending?.areaName).toBe("Paris");

    const pending = (await listPendingApplications()).filter((a) =>
      [first, ...others].some((id) => a.email === `${id}@exemple.fr`),
    );
    for (const application of pending) {
      expect(await decideApplication(application.id, true)).toBe(true);
    }
    expect((await moderatorStatus(first)).roles).toHaveLength(1);
    expect(await apply(first)).toEqual({ ok: false, error: "already" });
  });

  it("lets anyone contest a decision before a panel of 3", async () => {
    const target = { kind: "comment" as const, id: commentId };
    await reportContent(reporter, target, 1, "");
    expect((await listQueue(first)).some((item) => item.id === commentId)).toBe(
      true,
    );
    const decided = await decide(first, {
      ...target,
      decision: "removed",
      rule: 1,
      reason: "Ce commentaire ne fait que s’opposer sans argument.",
    });
    expect(decided.ok).toBe(true);
    const [action] = await db.query.moderationActions.findMany({
      where: (table, { and, eq }) =>
        and(eq(table.targetKind, "comment"), eq(table.targetId, commentId)),
    });

    expect(
      await contestDecision(first, action!.id, "Je conteste ma décision."),
    ).toEqual({
      ok: false,
      error: "own",
    });
    expect(
      await contestDecision(author, action!.id, "Ce n’était pas une insulte."),
    ).toEqual({ ok: true });
    expect(
      await contestDecision(reporter, action!.id, "Je conteste aussi."),
    ).toEqual({ ok: false, error: "already" });

    // Three moderators, never the one who decided, sit on the panel. The
    // local database may have other moderators of Paris: any can be picked.
    const panel = await db
      .select({ userId: moderators.userId })
      .from(appealPanelists)
      .innerJoin(appeals, eq(appeals.id, appealPanelists.appealId))
      .innerJoin(moderators, eq(moderators.id, appealPanelists.moderatorId))
      .where(eq(appeals.actionId, action!.id));
    const judges = panel.map((row) => row.userId);
    expect(judges).toHaveLength(3);
    expect(judges).not.toContain(first);
    expect(await appealsToJudge(first)).toEqual([]);
    // A judge from the local database may have other appeals waiting.
    const appeal = (await appealsToJudge(judges[0]!)).find(
      (waiting) => waiting.content?.id === commentId,
    );
    expect(appeal).toMatchObject({
      reason: "Ce n’était pas une insulte.",
      decision: "removed",
      content: expect.objectContaining({ text: "Je ne suis pas d’accord." }),
    });

    // Two of three reverse it: the comment comes back.
    expect(
      await voteOnAppeal(judges[0]!, appeal!.appealId, "reversed"),
    ).toMatchObject({
      ok: true,
      outcome: null,
    });
    expect(
      await voteOnAppeal(judges[1]!, appeal!.appealId, "reversed"),
    ).toMatchObject({
      ok: true,
      outcome: "reversed",
    });
    expect(await voteOnAppeal(judges[2]!, appeal!.appealId, "upheld")).toEqual({
      ok: false,
      error: "notFound",
    });
    const [comment] = await db
      .select({ removedAt: comments.removedAt })
      .from(comments)
      .where(eq(comments.id, commentId));
    expect(comment!.removedAt).toBeNull();
    expect(await getDecision(action!.id, null)).toMatchObject({
      appealOutcome: "reversed",
      panelSize: 3,
    });

    // Another moderator calls a removal vote; at least half say yes.
    expect(
      await callRemovalVote(first, appeal!.appealId, "Je me révoque moi-même."),
    ).toEqual({ ok: false, error: "own" });
    expect(
      await callRemovalVote(
        reporter,
        appeal!.appealId,
        "Je ne suis pas modérateur.",
      ),
    ).toEqual({ ok: false, error: "notModerator" });
    const called = await callRemovalVote(
      others[0]!,
      appeal!.appealId,
      "Retrait d’un commentaire qui respectait les règles.",
    );
    if (!called.ok) throw new Error(called.error);
    expect(
      await setStatement(
        first,
        called.voteId,
        "J’ai mal lu le commentaire, désolé.",
      ),
    ).toEqual({ ok: true });
    expect(await castRemovalBallot(first, called.voteId, false)).toEqual({
      ok: false,
      error: "own",
    });
    await castRemovalBallot(others[0]!, called.voteId, true);
    await castRemovalBallot(others[1]!, called.voteId, false);
    await castRemovalBallot(others[2]!, called.voteId, true);
    // Changing one's mind replaces the earlier ballot.
    await castRemovalBallot(others[1]!, called.voteId, true);

    const later = new Date(Date.now() + 8 * 86_400_000);
    expect(await closeDueRemovalVotes(later)).toContain(called.voteId);
    const decision = await getDecision(action!.id, null);
    expect(decision!.removalVotes[0]).toMatchObject({
      outcome: "removed",
      yesCount: 3,
      noCount: 0,
      statement: "J’ai mal lu le commentaire, désolé.",
    });
    expect((await moderatorStatus(first)).roles).toEqual([]);
  });
});
