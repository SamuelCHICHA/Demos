import { sql } from "drizzle-orm";

import { buildFranceAreas } from "./cog";
import { db } from "./index";
import { rulebook } from "./rulebook";
import { areas, rulebookRules } from "./schema";

/**
 * Fills the database with the data every environment needs.
 * Safe to run several times: existing rows are updated, not duplicated.
 */
export async function seed() {
  await db
    .insert(rulebookRules)
    .values(rulebook)
    .onConflictDoUpdate({
      target: rulebookRules.number,
      set: {
        title: sql`excluded.title`,
        description: sql`excluded.description`,
        updatedAt: sql`now()`,
      },
    });

  console.log(`Seeded ${rulebook.length} rulebook rules.`);

  const franceAreas = buildFranceAreas();
  // Insert in batches to stay well under PostgreSQL's parameter limit.
  const batchSize = 2000;
  await db.transaction(async (tx) => {
    for (let start = 0; start < franceAreas.length; start += batchSize) {
      await tx
        .insert(areas)
        .values(franceAreas.slice(start, start + batchSize))
        .onConflictDoUpdate({
          target: [areas.level, areas.code],
          set: {
            name: sql`excluded.name`,
            path: sql`excluded.path`,
            updatedAt: sql`now()`,
          },
        });
    }
  });

  console.log(`Seeded ${franceAreas.length} areas.`);
}
