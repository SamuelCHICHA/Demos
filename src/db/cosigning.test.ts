import { randomUUID } from "node:crypto";

import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cosignThreshold, getCosignStatus, setCosigned } from "./cosigning";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { listProposals, publishDraft, saveDraft } from "./proposals";
import { user } from "./schema";
import { seedAreas } from "./seed";

describe("cosignThreshold", () => {
  it("asks for 1% of the people of the area, and at least 25", () => {
    expect(cosignThreshold(0)).toBe(25);
    expect(cosignThreshold(2_500)).toBe(25);
    expect(cosignThreshold(2_501)).toBe(26);
    expect(cosignThreshold(2_100_000)).toBe(21_000);
  });
});

describe.skipIf(!process.env.DATABASE_URL)("co-signing", () => {
  const author = randomUUID();
  const lyonnais = randomUUID();
  const noPhone = randomUUID();
  // Enough Parisians to reach the minimum of 25 co-signers.
  const parisians = Array.from({ length: 25 }, () => randomUUID());
  const everyone = [author, lyonnais, noPhone, ...parisians];
  let proposalId: number;

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values(
      everyone.map((id) => ({
        id,
        name: "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
        phoneNumberVerified: id !== noPhone,
      })),
    );
    for (const id of [author, noPhone, ...parisians]) {
      await setHomeArea(id, "75056");
    }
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

  it("is only for people of the area with a confirmed phone, not the author", async () => {
    expect(await getCosignStatus(proposalId, null)).toMatchObject({
      count: 0,
      threshold: 25,
      blocked: "signedOut",
    });
    for (const [id, error] of [
      [author, "author"],
      [noPhone, "phone"],
      [lyonnais, "notInArea"],
    ] as const) {
      expect(await setCosigned(id, proposalId)).toEqual({ ok: false, error });
    }
    expect(await setCosigned(parisians[0]!, -1)).toEqual({
      ok: false,
      error: "notFound",
    });
  });

  it("counts each person once and lets them withdraw", async () => {
    const [first] = parisians;
    await setCosigned(first!, proposalId);
    const again = await setCosigned(first!, proposalId);
    expect(again).toMatchObject({
      ok: true,
      status: { count: 1, cosigned: true, qualified: false },
    });
    const withdrawn = await setCosigned(first!, proposalId, { withdraw: true });
    expect(withdrawn).toMatchObject({
      ok: true,
      status: { count: 0, cosigned: false },
    });
  });

  it("qualifies the proposal at the threshold, which then closes co-signing", async () => {
    for (const id of parisians.slice(0, 24)) {
      await setCosigned(id, proposalId);
    }
    expect(await getCosignStatus(proposalId, null)).toMatchObject({
      count: 24,
      qualified: false,
    });

    const last = await setCosigned(parisians[24]!, proposalId);
    expect(last).toMatchObject({
      ok: true,
      status: { count: 25, qualified: true, blocked: "closed" },
    });
    expect(
      await setCosigned(parisians[0]!, proposalId, { withdraw: true }),
    ).toEqual({ ok: false, error: "closed" });

    const [mostCosigned] = await listProposals({
      area: "commune:75056",
      sort: "cosigners",
    });
    expect(mostCosigned).toMatchObject({ id: proposalId, cosigners: 25 });
  });

  it("closes after the end date", async () => {
    const later = new Date(Date.now() + 31 * 86_400_000);
    expect(await getCosignStatus(proposalId, lyonnais, later)).toMatchObject({
      blocked: "closed",
    });
  });
});
