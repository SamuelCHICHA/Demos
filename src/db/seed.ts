import { sql } from "drizzle-orm";

import { db } from "./index";
import { rulebook } from "./rulebook";
import { rulebookRules } from "./schema";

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
}
