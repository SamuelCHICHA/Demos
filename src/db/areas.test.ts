import { count } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// These tests need a running database. Locally: `pnpm db:up && pnpm db:migrate`.
describe.skipIf(!process.env.DATABASE_URL)("areas tree", async () => {
  const { client, db } = await import("./index");
  const { areas } = await import("./schema");
  const { seedAreas } = await import("./seed");
  const { countAreasInside, getAreaWithAncestors } = await import("./areas");

  // Loading about 35,000 areas takes a few seconds, more on a slow machine.
  beforeAll(() => seedAreas(), 60_000);
  afterAll(() => client.end());

  it("gives a Paris resident every level, from the world to their commune", async () => {
    const levels = await getAreaWithAncestors("commune", "75056");

    expect(levels).toEqual([
      { level: "world", code: "WORLD", name: "Monde" },
      { level: "continent", code: "EU", name: "Europe" },
      { level: "country", code: "FR", name: "France" },
      { level: "region", code: "11", name: "Île-de-France" },
      { level: "department", code: "75", name: "Paris" },
      { level: "commune", code: "75056", name: "Paris" },
    ]);
  });

  it("finds everything inside an area", async () => {
    expect(
      await countAreasInside({ level: "department", code: "75" }, "commune"),
    ).toBe(1);
    expect(
      await countAreasInside({ level: "region", code: "11" }, "department"),
    ).toBe(8);
    expect(
      await countAreasInside({ level: "country", code: "FR" }, "commune"),
    ).toBe(34875);
  });

  it("handles Corsica's letter codes", async () => {
    const levels = await getAreaWithAncestors("commune", "2A004");

    expect(levels.map((area) => area.name)).toEqual([
      "Monde",
      "Europe",
      "France",
      "Corse",
      "Corse-du-Sud",
      "Ajaccio",
    ]);
  });

  it("can load the areas again without creating duplicates", async () => {
    await seedAreas();
    const [{ total }] = await db.select({ total: count() }).from(areas);

    expect(total).toBe(34997);
  }, 60_000);
});
