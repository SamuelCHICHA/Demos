import { and, asc, desc, eq, like, ne, sql, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { ProposalCategory } from "../lib/proposal-categories";
import type { DraftInput } from "../lib/proposal-draft";
import { toSearchText } from "../lib/search-text";
import { db } from "./index";
import { areas, homeAreas, proposalCosigners, proposals, user } from "./schema";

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

/** The stages after publication, in order. */
export const PROPOSAL_STAGES = [
  "framing",
  "building",
  "voting",
  "result",
  "closed",
] as const;
export type ProposalStage = (typeof PROPOSAL_STAGES)[number];

export type PublishResult =
  { ok: true } | { ok: false; error: "notFound" | "notYourArea" };

/**
 * Publishes one of the author's drafts: it becomes public, can no longer be
 * edited, and ends `durationDays` after now.
 */
export async function publishDraft(
  userId: string,
  id: number,
  now = new Date(),
): Promise<PublishResult> {
  const draft = await getDraft(userId, id);
  if (!draft) return { ok: false, error: "notFound" };
  // The author may have moved since writing it.
  if (!(await findAuthorArea(userId, draft.area))) {
    return { ok: false, error: "notYourArea" };
  }

  const endsAt = new Date(now.getTime() + draft.durationDays * 86_400_000);
  const published = await db
    .update(proposals)
    .set({
      status: "framing",
      publishedAt: now,
      endsAt,
      searchText: toSearchText(`${draft.title} ${draft.purpose}`),
    })
    .where(
      and(
        eq(proposals.id, id),
        eq(proposals.authorId, userId),
        eq(proposals.status, "draft"),
      ),
    )
    .returning({ id: proposals.id });
  return published.length > 0 ? { ok: true } : { ok: false, error: "notFound" };
}

const proposalColumns = {
  id: proposals.id,
  title: proposals.title,
  purpose: proposals.purpose,
  body: proposals.body,
  category: proposals.category,
  status: proposals.status,
  durationDays: proposals.durationDays,
  publishedAt: proposals.publishedAt,
  endsAt: proposals.endsAt,
  authorId: proposals.authorId,
  authorName: user.name,
  areaName: areas.name,
  areaLevel: areas.level,
  areaCode: areas.code,
  removedAt: proposals.removedAt,
};

/** A published proposal, which anyone can read. */
export async function getPublishedProposal(id: number) {
  const [proposal] = await db
    .select(proposalColumns)
    .from(proposals)
    .innerJoin(areas, eq(areas.id, proposals.areaId))
    .innerJoin(user, eq(user.id, proposals.authorId))
    .where(and(eq(proposals.id, id), ne(proposals.status, "draft")));
  return proposal ?? null;
}

/** One of the author's drafts, shown as it will look once published. */
export async function getDraftPreview(userId: string, id: number) {
  const [draft] = await db
    .select(proposalColumns)
    .from(proposals)
    .innerJoin(areas, eq(areas.id, proposals.areaId))
    .innerJoin(user, eq(user.id, proposals.authorId))
    .where(
      and(
        eq(proposals.id, id),
        eq(proposals.authorId, userId),
        eq(proposals.status, "draft"),
      ),
    );
  return draft ?? null;
}

export type FeedQuery = {
  /** The area, as "commune:75056". */
  area: string;
  category?: ProposalCategory;
  stage?: ProposalStage;
  /** Words to look for in the title and purpose. */
  search?: string;
  /** Ending soonest first, most co-signed first, or newest first. */
  sort?: "endsAt" | "cosigners" | "newest";
  limit?: number;
};

/** The conditions shared by the feed and its counts, apart from the area. */
function feedFilters({
  category,
  stage,
  search,
}: Pick<FeedQuery, "category" | "stage" | "search">) {
  const words = toSearchText(search ?? "")
    .split(" ")
    .filter((word) => word.length > 0)
    .slice(0, 8);
  return [
    stage ? eq(proposals.status, stage) : ne(proposals.status, "draft"),
    isNull(proposals.removedAt),
    category ? eq(proposals.category, category) : undefined,
    ...words.map((word) => like(proposals.searchText, `%${escapeLike(word)}%`)),
  ];
}

/**
 * How many published proposals match the filters in each of `areaKeys`,
 * keyed like them ("commune:75056").
 */
export async function countProposals(
  areaKeys: string[],
  filters: Pick<FeedQuery, "category" | "stage" | "search">,
) {
  const rows = await db
    .select({
      level: areas.level,
      code: areas.code,
      count: sql<number>`count(*)::int`,
    })
    .from(proposals)
    .innerJoin(areas, eq(areas.id, proposals.areaId))
    .where(
      and(
        sql`${areas.level}::text || ':' || ${areas.code} in ${areaKeys}`,
        ...feedFilters(filters),
      ),
    )
    .groupBy(areas.level, areas.code);
  const counts = new Map(areaKeys.map((key) => [key, 0]));
  for (const row of rows) counts.set(areaKey(row), row.count);
  return counts;
}

/** Published proposals of one area, never ranked by engagement. */
export async function listProposals({
  area,
  category,
  stage,
  search,
  sort = "endsAt",
  limit = 50,
}: FeedQuery) {
  const [level, code] = area.split(":");
  const cosigners = sql<number>`(
    select count(*)::int from ${proposalCosigners}
    where ${proposalCosigners.proposalId} = ${proposals.id}
  )`;

  return db
    .select({
      cosigners,
      id: proposals.id,
      title: proposals.title,
      purpose: proposals.purpose,
      category: proposals.category,
      status: proposals.status,
      endsAt: proposals.endsAt,
    })
    .from(proposals)
    .innerJoin(areas, eq(areas.id, proposals.areaId))
    .where(
      and(
        sql`${areas.level}::text = ${level}`,
        eq(areas.code, code ?? ""),
        ...feedFilters({ category, stage, search }),
      ),
    )
    .orderBy(
      ...(sort === "newest"
        ? [desc(proposals.publishedAt)]
        : sort === "cosigners"
          ? [desc(cosigners), asc(proposals.endsAt)]
          : [asc(proposals.endsAt)]),
      desc(proposals.id),
    )
    .limit(limit);
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}
