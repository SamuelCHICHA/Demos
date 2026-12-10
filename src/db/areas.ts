import { and, eq, sql } from "drizzle-orm";

import { db } from "./index";
import { areas } from "./schema";

type AreaLevel = (typeof areas.$inferSelect)["level"];

/**
 * Returns an area and all the areas above it, from the world down to the
 * area itself. For a commune, that is every level its residents vote at.
 */
export async function getAreaWithAncestors(level: AreaLevel, code: string) {
  const target = db
    .select({ path: areas.path })
    .from(areas)
    .where(and(eq(areas.level, level), eq(areas.code, code)));

  return db
    .select({ level: areas.level, code: areas.code, name: areas.name })
    .from(areas)
    .where(sql`${areas.path} @> (${target})`)
    .orderBy(sql`nlevel(${areas.path})`);
}

/** Counts the areas of a given level inside an area. */
export async function countAreasInside(
  parent: { level: AreaLevel; code: string },
  level: AreaLevel,
) {
  const parentPath = db
    .select({ path: areas.path })
    .from(areas)
    .where(and(eq(areas.level, parent.level), eq(areas.code, parent.code)));

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(areas)
    .where(and(eq(areas.level, level), sql`${areas.path} <@ (${parentPath})`));
  return row.count;
}
