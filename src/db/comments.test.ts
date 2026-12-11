import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  addComment,
  commentBlock,
  deleteComment,
  listComments,
  setUpvoted,
} from "./comments";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { proposals, user } from "./schema";
import { seedAreas } from "./seed";
import { createSubtext } from "./subtexts";

describe.skipIf(!process.env.DATABASE_URL)("comments", () => {
  const author = randomUUID();
  const lyonnais = randomUUID();
  const noPhone = randomUUID();
  const everyone = [author, lyonnais, noPhone];
  let proposalId: number;

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values(
      everyone.map((id) => ({
        id,
        name: id === lyonnais ? "Lou" : "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
        phoneNumberVerified: id !== noPhone,
      })),
    );
    await setHomeArea(author, "75056");
    await setHomeArea(lyonnais, "69123");
    const draft = await saveDraft(author, {
      title: "Des fontaines à eau dans chaque parc",
      purpose: "Permettre à tout le monde de boire gratuitement l’été.",
      body: "Installer une fontaine à eau potable dans chaque parc.",
      area: "commune:75056",
      category: "environment",
      durationDays: 30,
    });
    if (!draft.ok) throw new Error("not saved");
    proposalId = draft.id;
    await publishDraft(author, proposalId);
  }, 60_000);

  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, everyone));
  });

  it("is open to anyone with a confirmed phone, wherever they live", async () => {
    const target = { proposalId };
    expect(await commentBlock(lyonnais, target)).toBeUndefined();
    expect(await commentBlock(null, target)).toBe("signedOut");
    expect(await commentBlock(noPhone, target)).toBe("phone");
    expect(await commentBlock(lyonnais, { proposalId: -1 })).toBe("notFound");
    expect(await commentBlock(lyonnais, { proposalId, subtextId: -1 })).toBe(
      "notFound",
    );
  });

  it("threads replies and sorts by helpfulness", async () => {
    const target = { proposalId };
    const first = await addComment(author, target, "Premier commentaire.");
    const second = await addComment(
      lyonnais,
      target,
      "Un bon argument contre.",
    );
    if (!first.ok || !second.ok) throw new Error("not added");
    const reply = await addComment(author, target, "Merci, bien vu.", {
      parentId: second.id,
    });
    if (!reply.ok) throw new Error("not added");
    // Replies go to top-level comments only.
    expect(
      await addComment(lyonnais, target, "Réponse à une réponse.", {
        parentId: reply.id,
      }),
    ).toEqual({ ok: false, error: "parentNotFound" });

    expect(await setUpvoted(lyonnais, second.id)).toEqual({
      ok: false,
      error: "own",
    });
    expect(await setUpvoted(author, second.id)).toEqual({ ok: true });
    await setUpvoted(author, second.id);

    const threads = await listComments(target, author);
    expect(threads.map((thread) => thread.id)).toEqual([second.id, first.id]);
    expect(threads[0]).toMatchObject({
      body: "Un bon argument contre.",
      authorName: "Lou",
      upvotes: 1,
      upvoted: true,
      mine: false,
      replies: [{ id: reply.id, body: "Merci, bien vu.", mine: true }],
    });

    await setUpvoted(author, second.id, { remove: true });
    expect((await listComments(target, null))[0]).toMatchObject({
      id: first.id,
      upvotes: 0,
    });
  });

  it("keeps a deleted comment's replies, without its text", async () => {
    const target = { proposalId };
    const [, withReply] = await listComments(target, null);
    expect(await deleteComment(author, withReply!.id)).toBe(false);
    expect(await deleteComment(lyonnais, withReply!.id)).toBe(true);
    const deleted = (await listComments(target, null)).find(
      (thread) => thread.id === withReply!.id,
    );
    expect(deleted).toMatchObject({
      body: null,
      authorName: "",
      replies: [{}],
    });

    const lonely = await addComment(lyonnais, target, "À supprimer.");
    if (!lonely.ok) throw new Error("not added");
    await deleteComment(lyonnais, lonely.id);
    expect(
      (await listComments(target, null)).map((thread) => thread.id),
    ).not.toContain(lonely.id);
  });

  it("keeps subtext comments apart, and closes with the result", async () => {
    await db
      .update(proposals)
      .set({ status: "building", qualifiedAt: new Date() })
      .where(eq(proposals.id, proposalId));
    const subtext = await createSubtext(author, proposalId, {
      point: { title: "Article 2 : financement" },
      body: "Financer les fontaines par le budget participatif.",
      purpose: "Sans financement clair, la mesure ne sera jamais appliquée.",
    });
    if (!subtext.ok) throw new Error(subtext.error);
    const target = { proposalId, subtextId: subtext.id };
    await addComment(lyonnais, target, "Sur l’amendement.");
    expect(await listComments(target, null)).toHaveLength(1);
    expect(await listComments({ proposalId }, null)).toHaveLength(2);

    await db
      .update(proposals)
      .set({ status: "result" })
      .where(eq(proposals.id, proposalId));
    expect(await commentBlock(lyonnais, target)).toBe("closed");
  });
});
