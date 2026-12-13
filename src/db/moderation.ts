import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  isReportableRule,
  MODERATION_LIMITS,
  type ModerationTarget,
  type TargetRef,
  validateDecision,
  type DecisionError,
} from "@/lib/moderation";

import { db } from "./index";
import {
  areas,
  comments,
  debateMessages,
  debates,
  moderationActions,
  moderators,
  proposalArguments,
  proposals,
  reports,
  rulebookRules,
  subtexts,
  user,
} from "./schema";

/** Reported content, as moderators see it. */
export type TargetContent = TargetRef & {
  proposalId: number;
  proposalTitle: string;
  areaId: number;
  authorId: string;
  /** The text, or what an image shows. */
  text: string;
  /** Where it can be seen, in context. */
  href: string;
  removed: boolean;
};

/** The content behind a target, or null when it is gone or unpublished. */
export async function getTarget({
  kind,
  id,
}: TargetRef): Promise<TargetContent | null> {
  const proposal = {
    proposalId: proposals.id,
    proposalTitle: proposals.title,
    areaId: proposals.areaId,
    status: proposals.status,
  };
  const found = await (async () => {
    switch (kind) {
      case "proposal": {
        const [row] = await db
          .select({
            ...proposal,
            authorId: proposals.authorId,
            text: sql<string>`${proposals.title} || E'\\n\\n' || ${proposals.purpose} || E'\\n\\n' || ${proposals.body}`,
            removedAt: proposals.removedAt,
          })
          .from(proposals)
          .where(eq(proposals.id, id));
        return row && { ...row, href: `/proposals/${id}` };
      }
      case "subtext": {
        const [row] = await db
          .select({
            ...proposal,
            authorId: subtexts.authorId,
            text: sql<string>`${subtexts.body} || E'\\n\\n' || ${subtexts.purpose}`,
            removedAt: subtexts.removedAt,
          })
          .from(subtexts)
          .innerJoin(proposals, eq(proposals.id, subtexts.proposalId))
          .where(eq(subtexts.id, id));
        return (
          row && {
            ...row,
            href: `/proposals/${row.proposalId}/subtexts/${id}`,
          }
        );
      }
      case "comment": {
        const [row] = await db
          .select({
            ...proposal,
            authorId: comments.authorId,
            text: comments.body,
            removedAt: comments.removedAt,
            subtextId: comments.subtextId,
            deletedAt: comments.deletedAt,
          })
          .from(comments)
          .innerJoin(proposals, eq(proposals.id, comments.proposalId))
          .where(eq(comments.id, id));
        if (!row || row.deletedAt) return null;
        return {
          ...row,
          href: `/proposals/${row.proposalId}${row.subtextId ? `/subtexts/${row.subtextId}` : ""}#commentaire-${id}`,
        };
      }
      case "argument": {
        const [row] = await db
          .select({
            ...proposal,
            authorId: proposalArguments.authorId,
            text: sql<string>`${proposalArguments.claim} || E'\\n\\n' || ${proposalArguments.body}`,
            removedAt: proposalArguments.removedAt,
            subtextId: proposalArguments.subtextId,
            deletedAt: proposalArguments.deletedAt,
          })
          .from(proposalArguments)
          .innerJoin(proposals, eq(proposals.id, proposalArguments.proposalId))
          .where(eq(proposalArguments.id, id));
        if (!row || row.deletedAt) return null;
        return {
          ...row,
          href: `/proposals/${row.proposalId}${row.subtextId ? `/subtexts/${row.subtextId}` : ""}#argument-${id}`,
        };
      }
      case "debateMessage": {
        const [row] = await db
          .select({
            ...proposal,
            authorId: debateMessages.authorId,
            text: sql<string>`concat_ws(E'\\n\\n', nullif(${debateMessages.body}, ''), ${debateMessages.imageAlt})`,
            removedAt: debateMessages.removedAt,
            debateId: debateMessages.debateId,
          })
          .from(debateMessages)
          .innerJoin(debates, eq(debates.id, debateMessages.debateId))
          .innerJoin(proposals, eq(proposals.id, debates.proposalId))
          .where(eq(debateMessages.id, id));
        return (
          row && {
            ...row,
            href: `/proposals/${row.proposalId}/debates/${row.debateId}#message-${id}`,
          }
        );
      }
    }
  })();
  if (!found || found.status === "draft") return null;
  return {
    kind,
    id,
    proposalId: found.proposalId,
    proposalTitle: found.proposalTitle,
    areaId: found.areaId,
    authorId: found.authorId,
    text: found.text,
    href: found.href,
    removed: found.removedAt !== null,
  };
}

/** The rule numbers of the rulebook, as stored. */
export async function ruleNumbers() {
  const rows = await db
    .select({ number: rulebookRules.number })
    .from(rulebookRules);
  return rows.map((row) => row.number);
}

export type ReportError =
  | "signedOut"
  | "phone"
  | "notFound"
  | "removed"
  | "own"
  | "rule"
  | "details"
  | "already";

/** Reports content for breaking a rule of the rulebook. */
export async function reportContent(
  userId: string,
  target: TargetRef,
  rule: number,
  details: string,
): Promise<{ ok: true } | { ok: false; error: ReportError }> {
  const [person] = await db
    .select({ phoneVerified: user.phoneNumberVerified })
    .from(user)
    .where(eq(user.id, userId));
  if (!person) return { ok: false, error: "signedOut" };
  if (!person.phoneVerified) return { ok: false, error: "phone" };
  const content = await getTarget(target);
  if (!content) return { ok: false, error: "notFound" };
  if (content.removed) return { ok: false, error: "removed" };
  if (content.authorId === userId) return { ok: false, error: "own" };
  if (!isReportableRule(rule, await ruleNumbers())) {
    return { ok: false, error: "rule" };
  }
  if (details.trim().length > MODERATION_LIMITS.details) {
    return { ok: false, error: "details" };
  }
  const inserted = await db
    .insert(reports)
    .values({
      targetKind: target.kind,
      targetId: target.id,
      proposalId: content.proposalId,
      reporterId: userId,
      ruleNumber: rule,
      details: details.trim(),
    })
    .onConflictDoNothing()
    .returning({ id: reports.id });
  if (inserted.length === 0) return { ok: false, error: "already" };
  return { ok: true };
}

const modArea = alias(areas, "mod_area");
const proposalArea = alias(areas, "proposal_area");

/**
 * The moderator role `userId` holds for a proposal's area: one for that
 * area or an area containing it. Null when they don't moderate it.
 */
export async function moderatorFor(userId: string, areaId: number) {
  const [row] = await db
    .select({ id: moderators.id })
    .from(moderators)
    .innerJoin(modArea, eq(modArea.id, moderators.areaId))
    .innerJoin(proposalArea, eq(proposalArea.id, areaId))
    .where(
      and(
        eq(moderators.userId, userId),
        isNull(moderators.endedAt),
        sql`${proposalArea.path} <@ ${modArea.path}`,
      ),
    )
    .orderBy(desc(sql`nlevel(${modArea.path})`))
    .limit(1);
  return row?.id ?? null;
}

/** Whether `userId` moderates any area. */
export async function isModerator(userId: string) {
  const [row] = await db
    .select({ id: moderators.id })
    .from(moderators)
    .where(and(eq(moderators.userId, userId), isNull(moderators.endedAt)))
    .limit(1);
  return row !== undefined;
}

export type QueueItem = TargetContent & {
  /** How many open reports cite each rule. */
  rules: { number: number; count: number }[];
  /** What reporters added, without their names. */
  details: string[];
  firstReportedAt: Date;
};

/**
 * Reported content waiting for a decision, in the areas `userId` moderates,
 * oldest first. Their own content is left to other moderators.
 */
export async function listQueue(userId: string): Promise<QueueItem[]> {
  const open = await db
    .select({
      kind: reports.targetKind,
      id: reports.targetId,
      rule: reports.ruleNumber,
      details: reports.details,
      createdAt: reports.createdAt,
    })
    .from(reports)
    .innerJoin(proposals, eq(proposals.id, reports.proposalId))
    .innerJoin(proposalArea, eq(proposalArea.id, proposals.areaId))
    .where(
      and(
        isNull(reports.actionId),
        sql`exists (
          select 1 from ${moderators}
          join ${areas} on ${areas.id} = ${moderators.areaId}
          where ${moderators.userId} = ${userId}
            and ${moderators.endedAt} is null
            and ${proposalArea.path} <@ ${areas.path}
        )`,
      ),
    )
    .orderBy(reports.createdAt, reports.id);

  const groups = new Map<string, typeof open>();
  for (const report of open) {
    const key = `${report.kind}:${report.id}`;
    groups.set(key, [...(groups.get(key) ?? []), report]);
  }
  const items: QueueItem[] = [];
  for (const group of groups.values()) {
    const first = group[0]!;
    const content = await getTarget({ kind: first.kind, id: first.id });
    if (!content || content.authorId === userId) continue;
    const counts = new Map<number, number>();
    for (const report of group) {
      counts.set(report.rule, (counts.get(report.rule) ?? 0) + 1);
    }
    items.push({
      ...content,
      rules: [...counts]
        .map(([number, count]) => ({ number, count }))
        .sort((a, b) => b.count - a.count || a.number - b.number),
      details: group.map((report) => report.details).filter(Boolean),
      firstReportedAt: first.createdAt,
    });
  }
  return items;
}

const removable = {
  proposal: proposals,
  subtext: subtexts,
  comment: comments,
  argument: proposalArguments,
  debateMessage: debateMessages,
} as const;

/**
 * A moderator removes reported content or keeps it, citing a rule and
 * giving a public reason. Settles every open report on it.
 */
export async function decide(
  userId: string,
  input: TargetRef & { decision: string; rule: number; reason: string },
  now = new Date(),
): Promise<
  | { ok: true; proposalId: number }
  | { ok: false; error: DecisionError | "notFound" | "notModerator" | "own" }
> {
  const invalid = validateDecision({
    ...input,
    rules: await ruleNumbers(),
  });
  if (invalid) return { ok: false, error: invalid };
  const content = await getTarget(input);
  if (!content || content.removed) return { ok: false, error: "notFound" };
  if (content.authorId === userId) return { ok: false, error: "own" };
  const moderatorId = await moderatorFor(userId, content.areaId);
  if (!moderatorId) return { ok: false, error: "notModerator" };

  return db.transaction(async (tx) => {
    const settle = and(
      eq(reports.targetKind, input.kind),
      eq(reports.targetId, input.id),
      isNull(reports.actionId),
    );
    const [open] = await tx
      .select({ id: reports.id })
      .from(reports)
      .where(settle)
      .limit(1)
      .for("update");
    // Another moderator decided first.
    if (!open) return { ok: false as const, error: "notFound" as const };
    const [action] = await tx
      .insert(moderationActions)
      .values({
        moderatorId,
        targetKind: input.kind,
        targetId: input.id,
        proposalId: content.proposalId,
        decision: input.decision as "removed" | "kept",
        ruleNumber: input.rule,
        reason: input.reason.trim(),
        createdAt: now,
      })
      .returning({ id: moderationActions.id });
    if (input.decision === "removed") {
      const table = removable[input.kind];
      await tx
        .update(table)
        .set({ removedAt: now })
        .where(eq(table.id, input.id));
    }
    await tx.update(reports).set({ actionId: action!.id }).where(settle);
    return { ok: true as const, proposalId: content.proposalId };
  });
}

export type LogEntry = {
  id: number;
  createdAt: Date;
  kind: ModerationTarget;
  proposalId: number;
  proposalTitle: string;
  decision: "removed" | "kept";
  ruleNumber: number;
  ruleTitle: string;
  reason: string;
  moderatorNumber: number;
};

export const LOG_PAGE_SIZE = 50;

/**
 * The public moderation log, newest first, `LOG_PAGE_SIZE` at a time.
 * `before` is the id of the last entry of the previous page.
 */
export async function listLog(before?: number): Promise<LogEntry[]> {
  return db
    .select({
      id: moderationActions.id,
      createdAt: moderationActions.createdAt,
      kind: moderationActions.targetKind,
      proposalId: moderationActions.proposalId,
      proposalTitle: proposals.title,
      decision: moderationActions.decision,
      ruleNumber: moderationActions.ruleNumber,
      ruleTitle: rulebookRules.title,
      reason: moderationActions.reason,
      moderatorNumber: moderationActions.moderatorId,
    })
    .from(moderationActions)
    .innerJoin(proposals, eq(proposals.id, moderationActions.proposalId))
    .innerJoin(
      rulebookRules,
      eq(rulebookRules.number, moderationActions.ruleNumber),
    )
    .where(before ? lt(moderationActions.id, before) : undefined)
    .orderBy(desc(moderationActions.id))
    .limit(LOG_PAGE_SIZE);
}

/** The latest removal of each target, for notices next to removed content. */
export async function removalsOf(kind: ModerationTarget, ids: number[]) {
  if (ids.length === 0) return new Map<number, number>();
  const rows = await db
    .select({
      targetId: moderationActions.targetId,
      ruleNumber: moderationActions.ruleNumber,
    })
    .from(moderationActions)
    .where(
      and(
        eq(moderationActions.targetKind, kind),
        eq(moderationActions.decision, "removed"),
        inArray(moderationActions.targetId, ids),
      ),
    );
  return new Map(rows.map((row) => [row.targetId, row.ruleNumber]));
}

/**
 * Makes `userId` a moderator of an area, given as "region:11". Until
 * moderators can sign up (task 22), this is done by hand.
 */
export async function addModerator(userId: string, areaKey: string) {
  const [level, code] = areaKey.split(":");
  const [area] = await db
    .select({ id: areas.id })
    .from(areas)
    .where(
      and(sql`${areas.level}::text = ${level}`, eq(areas.code, code ?? "")),
    );
  if (!area) throw new Error(`Unknown area: ${areaKey}`);
  const [row] = await db
    .insert(moderators)
    .values({ userId, areaId: area.id })
    .onConflictDoNothing()
    .returning({ id: moderators.id });
  return row?.id ?? null;
}
