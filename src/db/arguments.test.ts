import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  addArgument,
  deleteArgument,
  listArguments,
  setArgumentSources,
  setArgumentUpvoted,
} from "./arguments";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { proposals, user } from "./schema";
import { seedAreas } from "./seed";

describe.skipIf(!process.env.DATABASE_URL)("arguments", () => {
  const author = randomUUID();
  const reader = randomUUID();
  const noPhone = randomUUID();
  const everyone = [author, reader, noPhone];
  let proposalId: number;
  const pro = {
    side: "pro" as const,
    claim: "Les volets extérieurs rafraîchissent vraiment",
    body: "Ils arrêtent le soleil avant la vitre, donc avant que la chaleur n’entre.",
    sources: [],
  };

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
    await setHomeArea(author, "75056");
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

  it("sorts each side by how convincing people found it", async () => {
    const target = { proposalId };
    expect(await addArgument(noPhone, target, pro)).toEqual({
      ok: false,
      error: "phone",
    });
    const first = await addArgument(author, target, pro);
    const second = await addArgument(reader, target, {
      ...pro,
      claim: "Moins de climatiseurs, moins de chaleur dans la rue",
      sources: ["https://librairie.ademe.fr/"],
    });
    const con = await addArgument(reader, target, {
      ...pro,
      side: "con",
      claim: "Le coût est élevé pour les petits propriétaires",
    });
    if (!first.ok || !second.ok || !con.ok) throw new Error("not added");

    expect(await setArgumentUpvoted(reader, second.id)).toEqual({
      ok: false,
      error: "own",
    });
    // Finding an argument of the other side convincing is fine.
    expect(await setArgumentUpvoted(author, second.id)).toEqual({ ok: true });
    expect(await setArgumentUpvoted(author, con.id)).toEqual({ ok: true });

    const sides = await listArguments(target, author);
    expect(sides.pro.map((argument) => argument.id)).toEqual([
      second.id,
      first.id,
    ]);
    expect(sides.pro[0]).toMatchObject({
      upvotes: 1,
      upvoted: true,
      mine: false,
      sources: ["https://librairie.ademe.fr/"],
    });
    expect(sides.con).toMatchObject([{ id: con.id, upvotes: 1 }]);

    await setArgumentUpvoted(author, second.id, { remove: true });
    expect((await listArguments(target, null)).pro[0]).toMatchObject({
      id: first.id,
      upvoted: false,
    });
  });

  it("lets authors add sources later, or delete", async () => {
    const target = { proposalId };
    const [mine] = (await listArguments(target, author)).pro.filter(
      (argument) => argument.mine,
    );
    expect(mine?.sources).toEqual([]);
    expect(
      await setArgumentSources(reader, mine!.id, ["https://exemple.fr/"]),
    ).toBe(false);
    expect(
      await setArgumentSources(author, mine!.id, ["https://exemple.fr/"]),
    ).toBe(true);
    expect(
      (await listArguments(target, null)).pro.find((a) => a.id === mine!.id)
        ?.sources,
    ).toEqual(["https://exemple.fr/"]);

    expect(await deleteArgument(reader, mine!.id)).toBe(false);
    expect(await deleteArgument(author, mine!.id)).toBe(true);
    expect(
      (await listArguments(target, null)).pro.map((argument) => argument.id),
    ).not.toContain(mine!.id);
  });

  it("closes with the result", async () => {
    await db
      .update(proposals)
      .set({ status: "result" })
      .where(eq(proposals.id, proposalId));
    expect(await addArgument(reader, { proposalId }, pro)).toEqual({
      ok: false,
      error: "closed",
    });
  });
});
