import { and, eq, like, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { toSearchText } from "../lib/search-text";
import { db } from "./index";
import { areas, homeAreas } from "./schema";

/** People can change their home commune once every 90 days. */
export const HOME_AREA_CHANGE_DAYS = 90;

export type CommuneMatch = {
  code: string;
  name: string;
  departmentCode: string;
  departmentName: string;
};

/**
 * Finds communes by name, ignoring accents, case and hyphens, so "saint
 * etienne" finds "Saint-Étienne". Names that start with the search come
 * first, then shorter names. Each result names its département, as many
 * communes share a name.
 */
export async function searchCommunes(
  query: string,
  limit = 10,
): Promise<CommuneMatch[]> {
  const term = toSearchText(query.slice(0, 100));
  if (term.length < 2) return [];

  const pattern = escapeLike(term);
  const rank = sql<number>`row_number() over (order by
    ${areas.searchName} = ${term} desc,
    ${areas.searchName} like ${`${pattern}%`} desc,
    length(${areas.name}),
    ${areas.name})`;

  // Pick the best matches first, then look up only their départements.
  const matches = db
    .select({
      code: areas.code,
      name: areas.name,
      path: areas.path,
      rank: rank.as("rank"),
    })
    .from(areas)
    .where(
      and(eq(areas.level, "commune"), like(areas.searchName, `%${pattern}%`)),
    )
    .orderBy(rank)
    .limit(limit)
    .as("matches");

  const department = alias(areas, "department");
  return db
    .select({
      code: matches.code,
      name: matches.name,
      departmentCode: department.code,
      departmentName: department.name,
    })
    .from(matches)
    .innerJoin(
      department,
      sql`${department.path} = subpath(${matches.path}, 0, nlevel(${matches.path}) - 1)`,
    )
    .orderBy(matches.rank);
}

/** Makes % and _ in a search match themselves in a LIKE pattern. */
function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

/** The person's home commune and every area above it, or null. */
export async function getHomeArea(userId: string) {
  const [home] = await db
    .select({
      code: areas.code,
      name: areas.name,
      path: areas.path,
      chosenAt: homeAreas.chosenAt,
    })
    .from(homeAreas)
    .innerJoin(areas, eq(areas.id, homeAreas.areaId))
    .where(eq(homeAreas.userId, userId));
  if (!home) return null;

  const levels = await db
    .select({ level: areas.level, code: areas.code, name: areas.name })
    .from(areas)
    .where(sql`${areas.path} @> ${home.path}::ltree`)
    .orderBy(sql`nlevel(${areas.path})`);

  return {
    code: home.code,
    name: home.name,
    chosenAt: home.chosenAt,
    nextChangeAt: nextChangeDate(home.chosenAt),
    levels,
  };
}

function nextChangeDate(chosenAt: Date) {
  return new Date(chosenAt.getTime() + HOME_AREA_CHANGE_DAYS * 86_400_000);
}

export type SetHomeAreaResult =
  | { ok: true }
  | { ok: false; error: "unknownCommune" }
  | { ok: false; error: "tooSoon"; nextChangeAt: Date };

/**
 * Sets the person's home commune. The first choice is free; after that,
 * a different commune can only be chosen once the waiting time has passed.
 */
export async function setHomeArea(
  userId: string,
  communeCode: string,
  now = new Date(),
): Promise<SetHomeAreaResult> {
  const [commune] = await db
    .select({ id: areas.id })
    .from(areas)
    .where(and(eq(areas.level, "commune"), eq(areas.code, communeCode)));
  if (!commune) return { ok: false, error: "unknownCommune" };

  const cutoff = new Date(now.getTime() - HOME_AREA_CHANGE_DAYS * 86_400_000);

  // One statement, so two requests at once cannot both get through.
  const saved = await db
    .insert(homeAreas)
    .values({ userId, areaId: commune.id, chosenAt: now })
    .onConflictDoUpdate({
      target: homeAreas.userId,
      set: { areaId: commune.id, chosenAt: now },
      setWhere: sql`${homeAreas.chosenAt} <= ${cutoff.toISOString()} and ${homeAreas.areaId} <> ${commune.id}`,
    })
    .returning({ userId: homeAreas.userId });
  if (saved.length > 0) return { ok: true };

  const [current] = await db
    .select({ areaId: homeAreas.areaId, chosenAt: homeAreas.chosenAt })
    .from(homeAreas)
    .where(eq(homeAreas.userId, userId));
  // Choosing the same commune again changes nothing and is not an error.
  if (!current || current.areaId === commune.id) return { ok: true };
  return {
    ok: false,
    error: "tooSoon",
    nextChangeAt: nextChangeDate(current.chosenAt),
  };
}

/** A commune and every area above it, from the world down. */
export async function getAreaChain(communeCode: string) {
  return db
    .select({ level: areas.level, code: areas.code, name: areas.name })
    .from(areas)
    .where(
      sql`${areas.path} @> (select path from ${areas} where level = 'commune' and code = ${communeCode})`,
    )
    .orderBy(sql`nlevel(${areas.path})`);
}
