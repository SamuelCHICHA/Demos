import { sql } from "drizzle-orm";

import { toSearchText } from "../lib/search-text";
import { buildFranceAreas } from "./cog";
import { db } from "./index";
import { rulebook } from "./rulebook";
import { areas, rulebookRules } from "./schema";

/**
 * Fills the database with the data every environment needs.
 * Safe to run several times: existing rows are updated, not duplicated.
 */
export async function seed() {
  await seedRulebook();
  await seedAreas();
}

export async function seedRulebook() {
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
      // Leave rules that have not changed untouched.
      setWhere: sql`(${rulebookRules.title}, ${rulebookRules.description})
        is distinct from (excluded.title, excluded.description)`,
    });

  console.log(`Seeded ${rulebook.length} rulebook rules.`);
}

export async function seedAreas() {
  const franceAreas = buildFranceAreas();
  // Insert in batches to stay well under PostgreSQL's parameter limit.
  const batchSize = 5000;
  await db.transaction(async (tx) => {
    for (let start = 0; start < franceAreas.length; start += batchSize) {
      await tx
        .insert(areas)
        .values(
          franceAreas
            .slice(start, start + batchSize)
            .map((area) => ({ ...area, searchName: toSearchText(area.name) })),
        )
        .onConflictDoUpdate({
          target: [areas.level, areas.code],
          set: {
            name: sql`excluded.name`,
            searchName: sql`excluded.search_name`,
            path: sql`excluded.path`,
            updatedAt: sql`now()`,
          },
          // Only rewrite areas that changed, such as a renamed commune.
          // Re-running the seed then writes almost nothing.
          setWhere: sql`(${areas.name}, ${areas.searchName}, ${areas.path})
            is distinct from (excluded.name, excluded.search_name, excluded.path)`,
        });
    }
  });

  console.log(`Seeded ${franceAreas.length} areas.`);
}
