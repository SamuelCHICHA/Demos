import { and, desc, eq, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  APPEAL_PANEL_SIZE,
  APPLICATION_LIMITS,
  appealDecision,
  pickAtRandom,
  REMOVAL_VOTE_DAYS,
  removalDecision,
  TEXT_LIMITS,
} from "@/lib/moderation";

import { db } from "./index";
import { addModerator, getTarget, type TargetContent } from "./moderation";
import {
  appealPanelists,
  appeals,
  areas,
  comments,
  debateMessages,
  homeAreas,
  moderationActions,
  moderatorApplications,
  moderators,
  proposalArguments,
  proposals,
  removalBallots,
  removalVotes,
  rulebookRules,
  subtexts,
  user,
} from "./schema";

const home = alias(areas, "home");
const modArea = alias(areas, "mod_area");
const target = alias(areas, "target_area");

const textOk = (text: string, min = TEXT_LIMITS.min, max = TEXT_LIMITS.max) =>
  text.trim().length >= min && text.trim().length <= max;

/* ------------------------------------------------------------------ */
/* Applications                                                        */
/* ------------------------------------------------------------------ */

/** The areas someone can apply to moderate: where they live, above the world. */
export async function applicableAreas(userId: string) {
  return db
    .select({ id: areas.id, level: areas.level, name: areas.name })
    .from(homeAreas)
    .innerJoin(home, eq(home.id, homeAreas.areaId))
    .innerJoin(areas, sql`${home.path} <@ ${areas.path}`)
    .where(and(eq(homeAreas.userId, userId), ne(areas.level, "world")))
    .orderBy(desc(sql`nlevel(${areas.path})`));
}

export type ApplicationError =
  "phone" | "area" | "motivation" | "rulebook" | "already" | "pending";

/** Applies to moderate an area where the person lives. */
export async function applyToModerate(
  userId: string,
  input: { areaId: number; motivation: string; acceptedRulebook: boolean },
): Promise<{ ok: true } | { ok: false; error: ApplicationError }> {
  const [person] = await db
    .select({ phoneVerified: user.phoneNumberVerified })
    .from(user)
    .where(eq(user.id, userId));
  if (!person?.phoneVerified) return { ok: false, error: "phone" };
  const allowed = await applicableAreas(userId);
  if (!allowed.some((area) => area.id === input.areaId)) {
    return { ok: false, error: "area" };
  }
  if (
    !textOk(
      input.motivation,
      APPLICATION_LIMITS.motivationMin,
      APPLICATION_LIMITS.motivationMax,
    )
  ) {
    return { ok: false, error: "motivation" };
  }
  if (!input.acceptedRulebook) return { ok: false, error: "rulebook" };
  const [current] = await db
    .select({ id: moderators.id })
    .from(moderators)
    .where(
      and(
        eq(moderators.userId, userId),
        eq(moderators.areaId, input.areaId),
        isNull(moderators.endedAt),
      ),
    );
  if (current) return { ok: false, error: "already" };
  const inserted = await db
    .insert(moderatorApplications)
    .values({
      userId,
      areaId: input.areaId,
      motivation: input.motivation.trim(),
      rulebookAcceptedAt: new Date(),
    })
    .onConflictDoNothing()
    .returning({ id: moderatorApplications.id });
  if (inserted.length === 0) return { ok: false, error: "pending" };
  return { ok: true };
}

/** The person's pending application and the areas they moderate. */
export async function moderatorStatus(userId: string) {
  const [pending] = await db
    .select({
      areaName: areas.name,
      createdAt: moderatorApplications.createdAt,
    })
    .from(moderatorApplications)
    .innerJoin(areas, eq(areas.id, moderatorApplications.areaId))
    .where(
      and(
        eq(moderatorApplications.userId, userId),
        eq(moderatorApplications.status, "pending"),
      ),
    );
  const roles = await db
    .select({ id: moderators.id, areaName: areas.name, level: areas.level })
    .from(moderators)
    .innerJoin(areas, eq(areas.id, moderators.areaId))
    .where(and(eq(moderators.userId, userId), isNull(moderators.endedAt)));
  return { pending: pending ?? null, roles };
}

/**
 * Whether the account is one of the team's, who approve moderators. They
 * are listed by email in ADMIN_EMAILS, comma-separated.
 */
export function isAdmin(email: string | null | undefined) {
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}

/** Applications waiting for the team, oldest first. */
export async function listPendingApplications() {
  return db
    .select({
      id: moderatorApplications.id,
      name: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      areaName: areas.name,
      areaLevel: areas.level,
      motivation: moderatorApplications.motivation,
      createdAt: moderatorApplications.createdAt,
    })
    .from(moderatorApplications)
    .innerJoin(user, eq(user.id, moderatorApplications.userId))
    .innerJoin(areas, eq(areas.id, moderatorApplications.areaId))
    .where(eq(moderatorApplications.status, "pending"))
    .orderBy(moderatorApplications.createdAt);
}

/**
 * The team approves an application, once they checked the person's
 * identity, or rejects it.
 */
export async function decideApplication(
  applicationId: number,
  approve: boolean,
  now = new Date(),
) {
  const [application] = await db
    .update(moderatorApplications)
    .set({ status: approve ? "approved" : "rejected", decidedAt: now })
    .where(
      and(
        eq(moderatorApplications.id, applicationId),
        eq(moderatorApplications.status, "pending"),
      ),
    )
    .returning({
      userId: moderatorApplications.userId,
      areaId: moderatorApplications.areaId,
    });
  if (!application) return false;
  if (approve) {
    const [area] = await db
      .select({ level: areas.level, code: areas.code })
      .from(areas)
      .where(eq(areas.id, application.areaId));
    await addModerator(application.userId, `${area!.level}:${area!.code}`);
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Moderators covering an area                                         */
/* ------------------------------------------------------------------ */

/**
 * Active moderators of an area or of an area containing it: in a small
 * area, moderators from the levels above fill in.
 */
async function moderatorsCovering(areaId: number) {
  return db
    .select({ id: moderators.id, userId: moderators.userId })
    .from(moderators)
    .innerJoin(modArea, eq(modArea.id, moderators.areaId))
    .innerJoin(target, eq(target.id, areaId))
    .where(
      and(isNull(moderators.endedAt), sql`${target.path} <@ ${modArea.path}`),
    );
}

/* ------------------------------------------------------------------ */
/* Appeals                                                             */
/* ------------------------------------------------------------------ */

export type AppealError =
  "signedOut" | "phone" | "notFound" | "already" | "own" | "reason";

/**
 * Contests a moderation decision. A panel of other moderators is picked at
 * random among those covering the content's area.
 */
export async function contestDecision(
  userId: string,
  actionId: number,
  reason: string,
  random: () => number = Math.random,
): Promise<{ ok: true } | { ok: false; error: AppealError }> {
  const [person] = await db
    .select({ phoneVerified: user.phoneNumberVerified })
    .from(user)
    .where(eq(user.id, userId));
  if (!person) return { ok: false, error: "signedOut" };
  if (!person.phoneVerified) return { ok: false, error: "phone" };
  const [action] = await db
    .select({
      id: moderationActions.id,
      kind: moderationActions.targetKind,
      targetId: moderationActions.targetId,
      areaId: proposals.areaId,
      moderatorUserId: moderators.userId,
    })
    .from(moderationActions)
    .innerJoin(proposals, eq(proposals.id, moderationActions.proposalId))
    .innerJoin(moderators, eq(moderators.id, moderationActions.moderatorId))
    .where(eq(moderationActions.id, actionId));
  if (!action) return { ok: false, error: "notFound" };
  if (action.moderatorUserId === userId) return { ok: false, error: "own" };
  if (!textOk(reason)) return { ok: false, error: "reason" };
  const content = await getTarget({ kind: action.kind, id: action.targetId });

  const excluded = new Set(
    [action.moderatorUserId, userId, content?.authorId].filter(Boolean),
  );
  const candidates = new Map<string, number>();
  for (const moderator of await moderatorsCovering(action.areaId)) {
    // One seat per person, even with several roles.
    if (!excluded.has(moderator.userId) && !candidates.has(moderator.userId)) {
      candidates.set(moderator.userId, moderator.id);
    }
  }
  const panel = pickAtRandom(
    [...candidates.values()],
    APPEAL_PANEL_SIZE,
    random,
  );

  return db.transaction(async (tx) => {
    const [appeal] = await tx
      .insert(appeals)
      .values({ actionId, contesterId: userId, reason: reason.trim() })
      .onConflictDoNothing()
      .returning({ id: appeals.id });
    if (!appeal) return { ok: false as const, error: "already" as const };
    if (panel.length > 0) {
      await tx
        .insert(appealPanelists)
        .values(
          panel.map((moderatorId) => ({ appealId: appeal.id, moderatorId })),
        );
    }
    return { ok: true as const };
  });
}

const removable = {
  proposal: proposals,
  subtext: subtexts,
  comment: comments,
  argument: proposalArguments,
  debateMessage: debateMessages,
} as const;

export type AppealToJudge = {
  appealId: number;
  reason: string;
  decision: "removed" | "kept";
  ruleNumber: number;
  ruleTitle: string;
  moderatorReason: string;
  content: TargetContent | null;
};

/** Appeals waiting for `userId`'s vote as a panel member. */
export async function appealsToJudge(userId: string): Promise<AppealToJudge[]> {
  const rows = await db
    .select({
      appealId: appeals.id,
      reason: appeals.reason,
      decision: moderationActions.decision,
      ruleNumber: moderationActions.ruleNumber,
      ruleTitle: rulebookRules.title,
      moderatorReason: moderationActions.reason,
      kind: moderationActions.targetKind,
      targetId: moderationActions.targetId,
    })
    .from(appealPanelists)
    .innerJoin(moderators, eq(moderators.id, appealPanelists.moderatorId))
    .innerJoin(appeals, eq(appeals.id, appealPanelists.appealId))
    .innerJoin(moderationActions, eq(moderationActions.id, appeals.actionId))
    .innerJoin(
      rulebookRules,
      eq(rulebookRules.number, moderationActions.ruleNumber),
    )
    .where(
      and(
        eq(moderators.userId, userId),
        isNull(moderators.endedAt),
        isNull(appealPanelists.vote),
        isNull(appeals.outcome),
      ),
    )
    .orderBy(appeals.createdAt);
  return Promise.all(
    rows.map(async ({ kind, targetId, ...row }) => ({
      ...row,
      content: await getTarget({ kind, id: targetId }),
    })),
  );
}

/**
 * A panel member votes to uphold or reverse the decision. Once a majority
 * agrees, the appeal is decided; a reversed removal brings the content
 * back, and a reversed "keep" removes it.
 */
export async function voteOnAppeal(
  userId: string,
  appealId: number,
  vote: "upheld" | "reversed",
  now = new Date(),
): Promise<
  | { ok: true; outcome: "upheld" | "reversed" | null; proposalId: number }
  | { ok: false; error: "notFound" }
> {
  return db.transaction(async (tx) => {
    const [appeal] = await tx
      .select({
        outcome: appeals.outcome,
        actionId: appeals.actionId,
      })
      .from(appeals)
      .where(eq(appeals.id, appealId))
      .for("update");
    if (!appeal || appeal.outcome)
      return { ok: false as const, error: "notFound" as const };
    const mine = await tx
      .update(appealPanelists)
      .set({ vote, votedAt: now })
      .where(
        and(
          eq(appealPanelists.appealId, appealId),
          isNull(appealPanelists.vote),
          inArray(
            appealPanelists.moderatorId,
            tx
              .select({ id: moderators.id })
              .from(moderators)
              .where(
                and(eq(moderators.userId, userId), isNull(moderators.endedAt)),
              ),
          ),
        ),
      )
      .returning({ moderatorId: appealPanelists.moderatorId });
    if (mine.length === 0)
      return { ok: false as const, error: "notFound" as const };

    const votes = await tx
      .select({ vote: appealPanelists.vote })
      .from(appealPanelists)
      .where(eq(appealPanelists.appealId, appealId));
    const outcome = appealDecision(votes.map((row) => row.vote));
    const [action] = await tx
      .select({
        kind: moderationActions.targetKind,
        targetId: moderationActions.targetId,
        decision: moderationActions.decision,
        proposalId: moderationActions.proposalId,
      })
      .from(moderationActions)
      .where(eq(moderationActions.id, appeal.actionId));
    if (outcome) {
      await tx
        .update(appeals)
        .set({ outcome, decidedAt: now })
        .where(eq(appeals.id, appealId));
      if (outcome === "reversed") {
        const table = removable[action!.kind];
        await tx
          .update(table)
          .set({ removedAt: action!.decision === "removed" ? null : now })
          .where(eq(table.id, action!.targetId));
      }
    }
    return { ok: true as const, outcome, proposalId: action!.proposalId };
  });
}

/* ------------------------------------------------------------------ */
/* Removal votes                                                       */
/* ------------------------------------------------------------------ */

/** The moderator who made the decision behind an appeal, and its area. */
async function appealContext(appealId: number) {
  const [row] = await db
    .select({
      moderatorId: moderationActions.moderatorId,
      moderatorUserId: moderators.userId,
      moderatorAreaId: moderators.areaId,
      moderatorEnded: moderators.endedAt,
      proposalAreaId: proposals.areaId,
    })
    .from(appeals)
    .innerJoin(moderationActions, eq(moderationActions.id, appeals.actionId))
    .innerJoin(moderators, eq(moderators.id, moderationActions.moderatorId))
    .innerJoin(proposals, eq(proposals.id, moderationActions.proposalId))
    .where(eq(appeals.id, appealId));
  return row ?? null;
}

/**
 * The moderators who can vote on removing a moderator: the other active
 * moderators of their area or of an area containing it, one per person.
 */
async function removalVoters(moderatorAreaId: number, concernedUserId: string) {
  const voters = new Map<string, number>();
  for (const moderator of await moderatorsCovering(moderatorAreaId)) {
    if (moderator.userId !== concernedUserId && !voters.has(moderator.userId)) {
      voters.set(moderator.userId, moderator.id);
    }
  }
  return voters;
}

export type RemovalError =
  | "notFound"
  | "notModerator"
  | "own"
  | "reason"
  | "already"
  | "closed"
  | "ended";

/**
 * Another moderator calls a vote on relieving the moderator whose decision
 * was contested. It stays open `REMOVAL_VOTE_DAYS` days.
 */
export async function callRemovalVote(
  userId: string,
  appealId: number,
  reason: string,
  now = new Date(),
): Promise<{ ok: true; voteId: number } | { ok: false; error: RemovalError }> {
  const context = await appealContext(appealId);
  if (!context) return { ok: false, error: "notFound" };
  if (context.moderatorEnded) return { ok: false, error: "ended" };
  if (context.moderatorUserId === userId) return { ok: false, error: "own" };
  const voters = await removalVoters(
    context.moderatorAreaId,
    context.moderatorUserId,
  );
  const callerId = voters.get(userId);
  if (!callerId) return { ok: false, error: "notModerator" };
  if (!textOk(reason)) return { ok: false, error: "reason" };
  const [vote] = await db
    .insert(removalVotes)
    .values({
      moderatorId: context.moderatorId,
      appealId,
      calledById: callerId,
      reason: reason.trim(),
      createdAt: now,
      closesAt: new Date(now.getTime() + REMOVAL_VOTE_DAYS * 86_400_000),
    })
    .onConflictDoNothing()
    .returning({ id: removalVotes.id });
  if (!vote) return { ok: false, error: "already" };
  return { ok: true, voteId: vote.id };
}

async function openVote(voteId: number, now: Date) {
  const [vote] = await db
    .select({
      id: removalVotes.id,
      moderatorId: removalVotes.moderatorId,
      closesAt: removalVotes.closesAt,
      outcome: removalVotes.outcome,
      moderatorUserId: moderators.userId,
      moderatorAreaId: moderators.areaId,
    })
    .from(removalVotes)
    .innerJoin(moderators, eq(moderators.id, removalVotes.moderatorId))
    .where(eq(removalVotes.id, voteId));
  if (!vote) return null;
  return { ...vote, open: !vote.outcome && now < vote.closesAt };
}

/** The moderator concerned explains their decision before the vote closes. */
export async function setStatement(
  userId: string,
  voteId: number,
  statement: string,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; error: RemovalError }> {
  const vote = await openVote(voteId, now);
  if (!vote || vote.moderatorUserId !== userId)
    return { ok: false, error: "notFound" };
  if (!vote.open) return { ok: false, error: "closed" };
  if (!textOk(statement)) return { ok: false, error: "reason" };
  await db
    .update(removalVotes)
    .set({ statement: statement.trim() })
    .where(eq(removalVotes.id, voteId));
  return { ok: true };
}

/** Another moderator votes yes (remove) or no, and can change their mind. */
export async function castRemovalBallot(
  userId: string,
  voteId: number,
  yes: boolean,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; error: RemovalError }> {
  const vote = await openVote(voteId, now);
  if (!vote) return { ok: false, error: "notFound" };
  if (vote.moderatorUserId === userId) return { ok: false, error: "own" };
  if (!vote.open) return { ok: false, error: "closed" };
  const voters = await removalVoters(
    vote.moderatorAreaId,
    vote.moderatorUserId,
  );
  const moderatorId = voters.get(userId);
  if (!moderatorId) return { ok: false, error: "notModerator" };
  // One ballot per person, whichever of their roles they vote with.
  await db
    .delete(removalBallots)
    .where(
      and(
        eq(removalBallots.voteId, voteId),
        inArray(
          removalBallots.moderatorId,
          db
            .select({ id: moderators.id })
            .from(moderators)
            .where(eq(moderators.userId, userId)),
        ),
      ),
    );
  await db.insert(removalBallots).values({ voteId, moderatorId, yes });
  return { ok: true };
}

/**
 * Closes removal votes whose time is up, and relieves the moderators the
 * vote removed. Run by the lifecycle engine. Returns the votes it closed.
 */
export async function closeDueRemovalVotes(now = new Date()) {
  const due = await db
    .select({ id: removalVotes.id, moderatorId: removalVotes.moderatorId })
    .from(removalVotes)
    .where(and(isNull(removalVotes.outcome), lte(removalVotes.closesAt, now)));
  for (const vote of due) {
    const ballots = await db
      .select({ yes: removalBallots.yes })
      .from(removalBallots)
      .where(eq(removalBallots.voteId, vote.id));
    const yes = ballots.filter((ballot) => ballot.yes).length;
    const no = ballots.length - yes;
    const outcome = removalDecision(yes, no);
    await db.transaction(async (tx) => {
      await tx
        .update(removalVotes)
        .set({ outcome, yesCount: yes, noCount: no })
        .where(and(eq(removalVotes.id, vote.id), isNull(removalVotes.outcome)));
      if (outcome === "removed") {
        await tx
          .update(moderators)
          .set({ endedAt: now })
          .where(
            and(
              eq(moderators.id, vote.moderatorId),
              isNull(moderators.endedAt),
            ),
          );
      }
    });
  }
  return due.map((vote) => vote.id);
}

export type RemovalVoteView = {
  id: number;
  moderatorNumber: number;
  reason: string;
  statement: string;
  createdAt: Date;
  closesAt: Date;
  outcome: "removed" | "kept" | null;
  yesCount: number | null;
  noCount: number | null;
  actionId: number;
};

const removalVoteColumns = {
  id: removalVotes.id,
  moderatorNumber: removalVotes.moderatorId,
  reason: removalVotes.reason,
  statement: removalVotes.statement,
  createdAt: removalVotes.createdAt,
  closesAt: removalVotes.closesAt,
  outcome: removalVotes.outcome,
  yesCount: removalVotes.yesCount,
  noCount: removalVotes.noCount,
  actionId: appeals.actionId,
};

/** Every removal vote, newest first, for the public log. Counts once closed. */
export async function listRemovalVotes(): Promise<RemovalVoteView[]> {
  return db
    .select(removalVoteColumns)
    .from(removalVotes)
    .innerJoin(appeals, eq(appeals.id, removalVotes.appealId))
    .orderBy(desc(removalVotes.id))
    .limit(50);
}

/**
 * Open removal votes `userId` takes part in: to vote on, or as the
 * moderator concerned, to explain themselves.
 */
export async function removalVotesFor(userId: string, now = new Date()) {
  const open = await db
    .select({
      ...removalVoteColumns,
      moderatorUserId: moderators.userId,
      moderatorAreaId: moderators.areaId,
    })
    .from(removalVotes)
    .innerJoin(appeals, eq(appeals.id, removalVotes.appealId))
    .innerJoin(moderators, eq(moderators.id, removalVotes.moderatorId))
    .where(
      and(
        isNull(removalVotes.outcome),
        sql`${removalVotes.closesAt} > ${now.toISOString()}::timestamptz`,
      ),
    );
  const result: (RemovalVoteView & {
    concerned: boolean;
    myBallot: boolean | null;
  })[] = [];
  for (const { moderatorUserId, moderatorAreaId, ...vote } of open) {
    const concerned = moderatorUserId === userId;
    if (!concerned) {
      const voters = await removalVoters(moderatorAreaId, moderatorUserId);
      if (!voters.has(userId)) continue;
    }
    const [ballot] = await db
      .select({ yes: removalBallots.yes })
      .from(removalBallots)
      .innerJoin(moderators, eq(moderators.id, removalBallots.moderatorId))
      .where(
        and(eq(removalBallots.voteId, vote.id), eq(moderators.userId, userId)),
      );
    result.push({ ...vote, concerned, myBallot: ballot?.yes ?? null });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* One decision, in public                                             */
/* ------------------------------------------------------------------ */

/** A decision of the log, with its appeal and removal vote if any. */
export async function getDecision(actionId: number, viewerId: string | null) {
  const [row] = await db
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
      moderatorUserId: moderators.userId,
      appealId: appeals.id,
      appealOutcome: appeals.outcome,
      appealCreatedAt: appeals.createdAt,
      appealDecidedAt: appeals.decidedAt,
    })
    .from(moderationActions)
    .innerJoin(proposals, eq(proposals.id, moderationActions.proposalId))
    .innerJoin(
      rulebookRules,
      eq(rulebookRules.number, moderationActions.ruleNumber),
    )
    .innerJoin(moderators, eq(moderators.id, moderationActions.moderatorId))
    .leftJoin(appeals, eq(appeals.actionId, moderationActions.id))
    .where(eq(moderationActions.id, actionId));
  if (!row) return null;
  const panelSize = row.appealId
    ? (
        await db
          .select({ id: appealPanelists.moderatorId })
          .from(appealPanelists)
          .where(eq(appealPanelists.appealId, row.appealId))
      ).length
    : 0;
  const votes = row.appealId
    ? await db
        .select(removalVoteColumns)
        .from(removalVotes)
        .innerJoin(appeals, eq(appeals.id, removalVotes.appealId))
        .where(eq(removalVotes.appealId, row.appealId))
        .orderBy(desc(removalVotes.id))
    : [];
  let canCallVote = false;
  if (viewerId && row.appealId && viewerId !== row.moderatorUserId) {
    const context = await appealContext(row.appealId);
    if (
      context &&
      !context.moderatorEnded &&
      !votes.some((vote) => !vote.outcome)
    ) {
      const voters = await removalVoters(
        context.moderatorAreaId,
        context.moderatorUserId,
      );
      canCallVote = voters.has(viewerId);
    }
  }
  const { moderatorUserId, ...decision } = row;
  return {
    ...decision,
    panelSize,
    removalVotes: votes,
    canCallVote,
    isTheModerator: viewerId === moderatorUserId,
  };
}

/** Appeal outcomes for the log's entries, by decision id. */
type AppealStatus = "pending" | "upheld" | "reversed";

export async function appealOutcomes(actionIds: number[]) {
  if (actionIds.length === 0) return new Map<number, AppealStatus>();
  const rows = await db
    .select({ actionId: appeals.actionId, outcome: appeals.outcome })
    .from(appeals)
    .where(inArray(appeals.actionId, actionIds));
  return new Map<number, AppealStatus>(
    rows.map((row) => [row.actionId, row.outcome ?? "pending"]),
  );
}
