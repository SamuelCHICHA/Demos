import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { listComments } from "./comments";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import {
  addModerator,
  decide,
  listLog,
  listQueue,
  reportContent,
} from "./moderation";
import { publishDraft, saveDraft } from "./proposals";
import { comments, proposals, reports, user } from "./schema";
import { seedAreas, seedRulebook } from "./seed";

describe.skipIf(!process.env.DATABASE_URL)("moderation", () => {
  const [author, ana, ben, moderator, lyonModerator] = Array.from(
    { length: 5 },
    () => randomUUID(),
  ) as [string, string, string, string, string];
  const people = [author, ana, ben, moderator, lyonModerator];
  let proposalId = 0;
  let commentId = 0;

  beforeAll(async () => {
    // A fresh database, as in CI, has no rulebook until it is seeded.
    await seedRulebook();
    await seedAreas();
    await db.insert(user).values(
      people.map((id) => ({
        id,
        name: id === author ? "Auteur" : "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
        phoneNumberVerified: true,
      })),
    );
    await setHomeArea(author, "75056");
    await addModerator(moderator, "region:11");
    await addModerator(lyonModerator, "commune:69123");
    const draft = await saveDraft(author, {
      title: "Plus de pistes cyclables",
      purpose: "Circuler à vélo en sécurité.",
      body: "Une piste cyclable protégée sur chaque grand axe.",
      area: "commune:75056",
      category: "mobility",
      durationDays: 30,
    });
    if (!draft.ok) throw new Error("not saved");
    proposalId = draft.id;
    await publishDraft(author, proposalId);
    const [comment] = await db
      .insert(comments)
      .values({ proposalId, authorId: author, body: "Vous êtes tous idiots." })
      .returning({ id: comments.id });
    commentId = comment!.id;
  }, 60_000);

  afterAll(async () => {
    await db.delete(proposals).where(eq(proposals.id, proposalId));
    await db.delete(user).where(inArray(user.id, people));
  });

  it("takes reports, queues them by area, and logs each decision", async () => {
    const target = { kind: "comment" as const, id: commentId };
    expect(await reportContent(ana, target, 1, "Insulte")).toEqual({
      ok: true,
    });
    expect(await reportContent(ana, target, 1, "")).toEqual({
      ok: false,
      error: "already",
    });
    expect(await reportContent(ben, target, 3, "")).toEqual({
      ok: false,
      error: "rule",
    });
    expect(await reportContent(author, target, 1, "")).toEqual({
      ok: false,
      error: "own",
    });
    expect(await reportContent(ben, target, 1, "")).toEqual({ ok: true });

    const [item] = await listQueue(moderator);
    expect(item).toMatchObject({
      kind: "comment",
      id: commentId,
      text: "Vous êtes tous idiots.",
      rules: [{ number: 1, count: 2 }],
      details: ["Insulte"],
    });
    // Lyon's moderator doesn't moderate Paris.
    expect(await listQueue(lyonModerator)).toEqual([]);
    const decision = {
      ...target,
      decision: "removed",
      rule: 1,
      reason: "Insulte envers les autres participants.",
    };
    expect(await decide(lyonModerator, decision)).toEqual({
      ok: false,
      error: "notModerator",
    });
    expect(await decide(moderator, { ...decision, reason: "Non" })).toEqual({
      ok: false,
      error: "reasonShort",
    });
    expect(await decide(moderator, decision)).toEqual({
      ok: true,
      proposalId,
    });
    expect(await decide(moderator, decision)).toEqual({
      ok: false,
      error: "notFound",
    });

    // The comment is hidden; the reports are settled; the log says why.
    const [thread] = await listComments({ proposalId }, null);
    expect(thread).toBeUndefined();
    expect(await listQueue(moderator)).toEqual([]);
    const settled = await db
      .select({ actionId: reports.actionId })
      .from(reports)
      .where(eq(reports.proposalId, proposalId));
    expect(settled.every((row) => row.actionId !== null)).toBe(true);
    const [entry] = await listLog();
    expect(entry).toMatchObject({
      kind: "comment",
      proposalId,
      decision: "removed",
      ruleNumber: 1,
      ruleTitle: "Pas d’insultes",
      reason: "Insulte envers les autres participants.",
    });
    expect(await reportContent(ana, target, 2, "")).toEqual({
      ok: false,
      error: "removed",
    });
  });
});
