import { asc } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { rulebook } from "./rulebook";

// These tests need a running database. Locally: `pnpm db:up && pnpm db:migrate`.
// In CI, a PostgreSQL service is started for them.
describe.skipIf(!process.env.DATABASE_URL)("rulebook seed", async () => {
  const { client, db } = await import("./index");
  const { rulebookRules } = await import("./schema");
  const { seedRulebook: seed } = await import("./seed");

  afterAll(() => client.end());

  it("stores the whole rulebook, in order", async () => {
    await seed();
    const rows = await db
      .select({ number: rulebookRules.number, title: rulebookRules.title })
      .from(rulebookRules)
      .orderBy(asc(rulebookRules.number));

    expect(rows).toEqual(
      rulebook.map(({ number, title }) => ({ number, title })),
    );
  });

  it("can run twice without creating duplicates", async () => {
    await seed();
    await seed();
    const rows = await db.select().from(rulebookRules);

    expect(rows).toHaveLength(rulebook.length);
  });
});

describe("rulebook", () => {
  it("numbers the rules 1, 2, 3… with no gaps", () => {
    expect(rulebook.map((rule) => rule.number)).toEqual(
      rulebook.map((_, index) => index + 1),
    );
  });
});
