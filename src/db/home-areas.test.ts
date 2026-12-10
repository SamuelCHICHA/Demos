import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "./index";
import { getHomeArea, searchCommunes, setHomeArea } from "./home-areas";
import { user } from "./schema";
import { seedAreas } from "./seed";

describe.skipIf(!process.env.DATABASE_URL)("home areas", () => {
  const userId = randomUUID();

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values({
      id: userId,
      name: "",
      email: `${userId}@exemple.fr`,
      emailVerified: true,
    });
  }, 60_000);

  afterAll(async () => {
    await db.delete(user).where(eq(user.id, userId));
  });

  describe("searchCommunes", () => {
    it("ignores accents, case and hyphens", async () => {
      const results = await searchCommunes("saint etienne");
      expect(results[0]).toMatchObject({
        code: "42218",
        name: "Saint-Étienne",
        departmentName: "Loire",
      });
    });

    it("puts the exact name first", async () => {
      const [first] = await searchCommunes("Paris");
      expect(first).toMatchObject({ code: "75056", departmentCode: "75" });
    });

    it("names the département of communes that share a name", async () => {
      const results = await searchCommunes("Saint-Martin", 50);
      const departments = new Set(results.map((r) => r.departmentCode));
      expect(departments.size).toBeGreaterThan(1);
    });

    it("waits for at least 2 letters", async () => {
      expect(await searchCommunes("p")).toEqual([]);
    });
  });

  describe("setHomeArea", () => {
    const start = new Date("2026-01-01T12:00:00Z");
    const days = (n: number) => new Date(start.getTime() + n * 86_400_000);

    it("saves the first choice with every level above it", async () => {
      expect(await setHomeArea(userId, "75056", start)).toEqual({ ok: true });

      const home = await getHomeArea(userId);
      expect(home?.levels.map((l) => l.name)).toEqual([
        "Monde",
        "Europe",
        "France",
        "Île-de-France",
        "Paris",
        "Paris",
      ]);
    });

    it("refuses another commune before 90 days", async () => {
      expect(await setHomeArea(userId, "69123", days(30))).toEqual({
        ok: false,
        error: "tooSoon",
        nextChangeAt: days(90),
      });
      expect((await getHomeArea(userId))?.code).toBe("75056");
    });

    it("accepts the same commune again at any time", async () => {
      expect(await setHomeArea(userId, "75056", days(31))).toEqual({
        ok: true,
      });
    });

    it("accepts another commune after 90 days", async () => {
      expect(await setHomeArea(userId, "69123", days(90))).toEqual({
        ok: true,
      });
      expect((await getHomeArea(userId))?.name).toBe("Lyon");
    });

    it("refuses codes that are not communes", async () => {
      expect(await setHomeArea(userId, "75")).toEqual({
        ok: false,
        error: "unknownCommune",
      });
    });
  });
});
