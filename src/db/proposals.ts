import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { DraftInput } from "../lib/proposal-draft";
import { db } from "./index";
import { areas, homeAreas, proposals } from "./schema";

const home = alias(areas, "home");

/** How the form names an area: its level and code, such as "commune:75056". */
export function areaKey(area: { level: string; code: string }) {
  return `${area.level}:${area.code}`;
}

/**
 * The id of the area the form named, if it is one of the author's home
 * areas: their commune or any level above it.
 */
async function findAuthorArea(userId: string, key: string) {
  const [level, code] = key.split(":");
  const [area] = await db
    .select({ id: areas.id })
    .from(areas)
    .innerJoin(homeAreas, eq(homeAreas.userId, userId))
    .innerJoin(home, eq(home.id, homeAreas.areaId))
    .where(
      and(
        sql`${areas.level}::text = ${level}`,
        eq(areas.code, code ?? ""),
        sql`${areas.path} @> ${home.path}`,
      ),
    );
  return area?.id ?? null;
}

export type SaveDraftResult =
  { ok: true; id: number } | { ok: false; error: "notYourArea" | "notFound" };

/** Creates a draft, or updates one of the author's drafts when `id` is set. */
export async function saveDraft(
  userId: string,
  draft: DraftInput,
  id?: number,
): Promise<SaveDraftResult> {
  const areaId = await findAuthorArea(userId, draft.area);
  if (!areaId) return { ok: false, error: "notYourArea" };

  const values = {
    areaId,
    category: draft.category,
    title: draft.title,
    purpose: draft.purpose,
    body: draft.body,
    durationDays: draft.durationDays,
  };

  if (id === undefined) {
    const [created] = await db
      .insert(proposals)
      .values({ ...values, authorId: userId })
      .returning({ id: proposals.id });
    return { ok: true, id: created!.id };
  }

  const [updated] = await db
    .update(proposals)
    .set(values)
    .where(
      and(
        eq(proposals.id, id),
        eq(proposals.authorId, userId),
        eq(proposals.status, "draft"),
      ),
    )
    .returning({ id: proposals.id });
  return updated
    ? { ok: true, id: updated.id }
    : { ok: false, error: "notFound" };
}

/** One of the author's drafts, as the form shows it. */
export async function getDraft(userId: string, id: number) {
  const [draft] = await db
    .select({
      id: proposals.id,
      title: proposals.title,
      purpose: proposals.purpose,
      body: proposals.body,
      category: proposals.category,
      durationDays: proposals.durationDays,
      areaLevel: areas.level,
      areaCode: areas.code,
    })
    .from(proposals)
    .innerJoin(areas, eq(areas.id, proposals.areaId))
    .where(
      and(
        eq(proposals.id, id),
        eq(proposals.authorId, userId),
        eq(proposals.status, "draft"),
      ),
    );
  if (!draft) return null;
  const { areaLevel, areaCode, ...rest } = draft;
  return { ...rest, area: areaKey({ level: areaLevel, code: areaCode }) };
}

/** The author's drafts, last edited first. */
export async function listDrafts(userId: string) {
  return db
    .select({
      id: proposals.id,
      title: proposals.title,
      updatedAt: proposals.updatedAt,
      areaName: areas.name,
      areaLevel: areas.level,
    })
    .from(proposals)
    .innerJoin(areas, eq(areas.id, proposals.areaId))
    .where(and(eq(proposals.authorId, userId), eq(proposals.status, "draft")))
    .orderBy(desc(proposals.updatedAt), desc(proposals.id));
}
