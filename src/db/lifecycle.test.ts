import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getCosignStatus } from "./cosigning";
import { db } from "./index";
import { advanceProposals } from "./lifecycle";
import { areas, proposals, user } from "./schema";
import { seedAreas } from "./seed";

const DAY = 86_400_000;

describe.skipIf(!process.env.DATABASE_URL)("advanceProposals", () => {
  const author = randomUUID();
  const start = new Date("2027-03-01T10:00:00Z");
  const after = (days: number) => new Date(start.getTime() + days * DAY);
  let ids: Record<string, number>;

  async function stageOf(id: number) {
    const [row] = await db
      .select({ status: proposals.status })
      .from(proposals)
      .where(eq(proposals.id, id));
    return row?.status;
  }

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values({
      id: author,
      name: "",
      email: `${author}@exemple.fr`,
      emailVerified: true,
    });
    const [paris] = await db
      .select({ id: areas.id })
      .from(areas)
      .where(eq(areas.code, "75056"));
    const base = {
      authorId: author,
      areaId: paris!.id,
      category: "environment" as const,
      title: "Une proposition pour tester les étapes",
      purpose:
        "Vérifier que les propositions avancent d’étape à la bonne date.",
      body: "Texte.",
      durationDays: 30,
      publishedAt: start,
      endsAt: after(30),
    };
    const rows = await db
      .insert(proposals)
      .values([
        { ...base, status: "framing" },
        { ...base, status: "framing", qualifiedAt: after(2) },
        { ...base, status: "draft" },
      ])
      .returning({ id: proposals.id });
    ids = {
      notQualified: rows[0]!.id,
      qualified: rows[1]!.id,
      draft: rows[2]!.id,
    };
  });

  afterAll(async () => {
    await db.delete(user).where(eq(user.id, author));
  });

  it("follows the stages, on time", async () => {
    // Only ours: the database may hold other proposals.
    const only = Object.values(ids);
    const advance = async (now: Date) =>
      (await advanceProposals(now, { only })).sort();

    // Day 3: the qualified proposal moves to building.
    expect(await advance(after(3))).toEqual([ids.qualified]);
    expect(await stageOf(ids.qualified)).toBe("building");
    expect(await stageOf(ids.notQualified)).toBe("framing");
    // Running again changes nothing.
    expect(await advance(after(3))).toEqual([]);

    // Co-signing stays open until the final vote would open (day 23).
    expect(
      (
        await getCosignStatus(
          { kind: "proposal", id: ids.notQualified! },
          null,
          after(22.9),
        )
      )?.blocked,
    ).toBe("signedOut");
    expect(
      (
        await getCosignStatus(
          { kind: "proposal", id: ids.notQualified! },
          null,
          after(23),
        )
      )?.blocked,
    ).toBe("closed");

    // Day 23: the final vote opens for the qualified one; the other closes.
    expect(await advance(after(22.9))).toEqual([]);
    expect(await advance(after(23))).toEqual(
      [ids.qualified, ids.notQualified].sort(),
    );
    expect(await stageOf(ids.qualified)).toBe("voting");
    expect(await stageOf(ids.notQualified)).toBe("closed");

    // Day 30: the result.
    expect(await advance(after(30))).toEqual([ids.qualified]);
    expect(await stageOf(ids.qualified)).toBe("result");
    expect(await stageOf(ids.draft)).toBe("draft");
  });

  it("catches up when it did not run for a while", async () => {
    const [late] = await db
      .insert(proposals)
      .values({
        authorId: author,
        areaId: (await db.select({ id: areas.id }).from(areas).limit(1))[0]!.id,
        category: "other",
        status: "framing",
        title: "Une proposition qui attendait",
        purpose: "Vérifier que le moteur rattrape son retard.",
        body: "Texte.",
        durationDays: 7,
        publishedAt: start,
        endsAt: after(7),
        qualifiedAt: after(1),
      })
      .returning({ id: proposals.id });
    await advanceProposals(after(40), { only: [late!.id] });
    expect(await stageOf(late!.id)).toBe("result");
    await db.delete(proposals).where(inArray(proposals.id, [late!.id]));
  });
});
