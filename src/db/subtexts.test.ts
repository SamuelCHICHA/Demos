import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getCosignStatus, setCosigned } from "./cosigning";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { proposals, user } from "./schema";
import { seedAreas } from "./seed";
import {
  createSubtext,
  getSubtext,
  listPoints,
  subtextBlock,
} from "./subtexts";

const DAY = 86_400_000;

describe.skipIf(!process.env.DATABASE_URL)("subtexts", () => {
  const author = randomUUID();
  const lyonnais = randomUUID();
  const parisians = Array.from({ length: 26 }, () => randomUUID());
  const [writer, rival] = parisians;
  const everyone = [author, lyonnais, ...parisians];
  let proposalId: number;
  const subtext = {
    body: "Financer les fontaines par le budget participatif de la ville.",
    purpose: "Sans financement clair, la mesure ne sera jamais appliquée.",
  };

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values(
      everyone.map((id) => ({
        id,
        name: id === writer ? "Camille" : "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
        phoneNumberVerified: true,
      })),
    );
    for (const id of [author, ...parisians]) await setHomeArea(id, "75056");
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

  it("waits for co-writing: the proposal must have qualified", async () => {
    expect(await subtextBlock(writer!, proposalId)).toBe("closed");
    expect(
      await createSubtext(writer!, proposalId, {
        ...subtext,
        point: { title: "Article 2 : financement" },
      }),
    ).toEqual({ ok: false, error: "closed" });

    await db
      .update(proposals)
      .set({ status: "building", qualifiedAt: new Date() })
      .where(eq(proposals.id, proposalId));
    expect(await subtextBlock(writer!, proposalId)).toBeUndefined();
    expect(await subtextBlock(null, proposalId)).toBe("signedOut");
    expect(await subtextBlock(lyonnais, proposalId)).toBe("notInArea");
    expect(await subtextBlock(writer!, -1)).toBe("notFound");
  });

  it("groups competing subtexts by point", async () => {
    const first = await createSubtext(writer!, proposalId, {
      ...subtext,
      point: { title: "Article 2 : financement" },
    });
    if (!first.ok) throw new Error(first.error);
    const [point] = await listPoints(proposalId);

    const competing = await createSubtext(rival!, proposalId, {
      body: "Financer les fontaines par une taxe sur les bouteilles en plastique.",
      purpose: "Faire payer ce qui pollue, plutôt que le budget de tous.",
      point: { id: point!.id },
    });
    if (!competing.ok) throw new Error(competing.error);
    expect(
      await createSubtext(rival!, proposalId, {
        ...subtext,
        point: { id: -1 },
      }),
    ).toEqual({ ok: false, error: "pointNotFound" });

    // The rival's subtext gets a co-signer, so it comes first.
    await setCosigned(writer!, { kind: "subtext", id: competing.id });
    const points = await listPoints(proposalId);
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({
      title: "Article 2 : financement",
      subtexts: [
        { id: competing.id, cosigners: 1, qualified: false },
        { id: first.id, cosigners: 0, authorName: "Camille" },
      ],
    });

    expect(await getSubtext(proposalId, first.id)).toMatchObject({
      pointTitle: "Article 2 : financement",
      proposalTitle: "Des fontaines à eau dans chaque parc",
      ...subtext,
    });
    expect(await getSubtext(proposalId + 1, first.id)).toBeNull();
  });

  it("follows the co-signing rules of proposals", async () => {
    const [point] = await listPoints(proposalId);
    const [, first] = point!.subtexts;
    const target = { kind: "subtext" as const, id: first!.id };

    expect(await setCosigned(writer!, target)).toEqual({
      ok: false,
      error: "author",
    });
    expect(await setCosigned(lyonnais, target)).toEqual({
      ok: false,
      error: "notInArea",
    });
    for (const id of parisians.slice(1)) await setCosigned(id, target);
    expect(await getCosignStatus(target, null)).toMatchObject({
      count: 25,
      threshold: 25,
      qualified: true,
      blocked: "closed",
    });

    // Co-signing and new subtexts stop when the final vote opens (day 23).
    const voteOpens = new Date(Date.now() + 23.1 * DAY);
    const [, rivalSubtext] = (await listPoints(proposalId))[0]!.subtexts;
    expect(
      (
        await getCosignStatus(
          { kind: "subtext", id: rivalSubtext!.id },
          rival!,
          voteOpens,
        )
      )?.blocked,
    ).toBe("closed");
    expect(await subtextBlock(writer!, proposalId, voteOpens)).toBe("closed");
  });
});
