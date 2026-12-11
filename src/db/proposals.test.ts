import { randomUUID } from "node:crypto";

import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { DraftInput } from "../lib/proposal-draft";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import {
  countProposals,
  getDraft,
  getDraftPreview,
  getPublishedProposal,
  listDrafts,
  listProposals,
  publishDraft,
  saveDraft,
} from "./proposals";
import { user } from "./schema";
import { seedAreas } from "./seed";

describe.skipIf(!process.env.DATABASE_URL)("proposal drafts", () => {
  const author = randomUUID();
  const other = randomUUID();

  const draft: DraftInput = {
    title: "Des fontaines à eau dans chaque parc",
    purpose: "Permettre à tout le monde de boire gratuitement l’été.",
    body: "Installer une fontaine à eau potable dans chaque parc.",
    area: "commune:75056",
    category: "environment",
    durationDays: 30,
  };

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values(
      [author, other].map((id) => ({
        id,
        name: "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
      })),
    );
    await setHomeArea(author, "75056");
  }, 60_000);

  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, [author, other]));
  });

  it("saves a draft in the author's commune", async () => {
    const result = await saveDraft(author, draft);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await getDraft(author, result.id)).toMatchObject({
      ...draft,
      id: result.id,
    });
  });

  it("accepts any level above the author's commune", async () => {
    for (const area of ["region:11", "country:FR", "world:WORLD"]) {
      const result = await saveDraft(author, { ...draft, area });
      expect(result, area).toMatchObject({ ok: true });
    }
  });

  it("refuses an area the author does not live in", async () => {
    expect(
      await saveDraft(author, { ...draft, area: "commune:69123" }),
    ).toEqual({ ok: false, error: "notYourArea" });
    expect(await saveDraft(other, draft)).toEqual({
      ok: false,
      error: "notYourArea",
    });
  });

  it("lets only the author edit and see their drafts", async () => {
    const created = await saveDraft(author, draft);
    if (!created.ok) throw new Error("not saved");

    const edited = await saveDraft(
      author,
      { ...draft, title: "Des fontaines dans les parcs" },
      created.id,
    );
    expect(edited).toEqual({ ok: true, id: created.id });
    expect(await getDraft(other, created.id)).toBeNull();

    await setHomeArea(other, "75056");
    expect(await saveDraft(other, draft, created.id)).toEqual({
      ok: false,
      error: "notFound",
    });

    const [latest] = await listDrafts(author);
    expect(latest).toMatchObject({
      id: created.id,
      title: "Des fontaines dans les parcs",
      areaName: "Paris",
      areaLevel: "commune",
    });
    expect(await listDrafts(other)).toEqual([]);
  });

  it("publishes a draft, which anyone can then read", async () => {
    const created = await saveDraft(author, {
      ...draft,
      title: "Des bancs à l’ombre près des écoles",
      category: "education",
      durationDays: 14,
    });
    if (!created.ok) throw new Error("not saved");
    expect(await getPublishedProposal(created.id)).toBeNull();
    expect(await getDraftPreview(author, created.id)).not.toBeNull();

    expect(await publishDraft(other, created.id)).toEqual({
      ok: false,
      error: "notFound",
    });
    const now = new Date("2027-01-04T10:00:00Z");
    expect(await publishDraft(author, created.id, now)).toEqual({ ok: true });

    const published = await getPublishedProposal(created.id);
    expect(published).toMatchObject({
      status: "framing",
      publishedAt: now,
      endsAt: new Date("2027-01-18T10:00:00Z"),
      areaName: "Paris",
    });
    // Published proposals are no longer drafts: they can't be edited.
    expect(await getDraft(author, created.id)).toBeNull();
    expect(await saveDraft(author, draft, created.id)).toEqual({
      ok: false,
      error: "notFound",
    });
    expect(await publishDraft(author, created.id)).toEqual({
      ok: false,
      error: "notFound",
    });

    // Newest first: the local database may hold many other proposals.
    const feed = await listProposals({
      area: "commune:75056",
      sort: "newest",
    });
    expect(feed.map((proposal) => proposal.id)).toContain(created.id);
    const found = await listProposals({
      area: "commune:75056",
      search: "BANCS ombre ecoles",
      category: "education",
      stage: "framing",
    });
    expect(found.map((proposal) => proposal.id)).toEqual([created.id]);
    for (const query of [
      { search: "fontaines" },
      { category: "health" as const },
      { stage: "voting" as const },
    ]) {
      const none = await listProposals({ area: "commune:75056", ...query });
      expect(none.map((proposal) => proposal.id)).not.toContain(created.id);
    }
    expect(
      (await listProposals({ area: "country:FR" })).map((p) => p.id),
    ).not.toContain(created.id);

    const counts = await countProposals(["commune:75056", "world:WORLD"], {
      search: "BANCS ombre ecoles",
    });
    expect(counts.get("commune:75056")).toBeGreaterThanOrEqual(1);
    expect(counts.get("world:WORLD")).toBe(0);
  });
});
