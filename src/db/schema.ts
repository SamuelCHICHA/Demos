import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  primaryKey,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { PROPOSAL_CATEGORIES } from "../lib/proposal-categories";
import type { Breakdown } from "../lib/results";

import { user } from "./auth-schema";

export * from "./auth-schema";

/** A PostgreSQL `ltree` path, such as `world.europe.fr.r11.d75.c75056`. */
const ltree = customType<{ data: string }>({
  dataType: () => "ltree",
});

/**
 * The community rules that every moderation decision must cite.
 * The text is shown to users, so it is in French.
 */
export const rulebookRules = pgTable("rulebook_rules", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  /** Position in the rulebook, starting at 1. */
  number: smallint().notNull().unique(),
  title: text().notNull(),
  description: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** The six levels of the areas tree, from the largest to the smallest. */
export const areaLevel = pgEnum("area_level", [
  "world",
  "continent",
  "country",
  "region",
  "department",
  "commune",
]);

/**
 * Every place a proposal can belong to, as one tree.
 * `path` lists the area and all its ancestors, so finding everything inside
 * an area (or everything above it) is a single indexed query.
 */
export const areas = pgTable(
  "areas",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    level: areaLevel().notNull(),
    /** Official code: ISO 3166 for countries, INSEE for French areas. */
    code: text().notNull(),
    /** Display name, in French. */
    name: text().notNull(),
    /** The name without accents or hyphens, for searching (see toSearchText). */
    searchName: text().notNull().default(""),
    path: ltree().notNull().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique().on(table.level, table.code),
    index("areas_path_gist").using("gist", table.path),
  ],
);

/**
 * Each person's home commune. The levels above it (département, région,
 * country, and so on) come from the commune's path in `areas`.
 */
export const homeAreas = pgTable("home_areas", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  areaId: integer()
    .notNull()
    .references(() => areas.id),
  /** When the commune was last chosen, to limit how often it changes. */
  chosenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** What a proposal is about (see PROPOSAL_CATEGORIES). */
export const proposalCategory = pgEnum(
  "proposal_category",
  PROPOSAL_CATEGORIES,
);

/**
 * Where a proposal is in its life: a private draft, then the stages of the
 * plan (framing, building, final vote, result). A proposal that has not
 * qualified when its final vote should open is closed instead.
 */
export const proposalStatus = pgEnum("proposal_status", [
  "draft",
  "framing",
  "building",
  "voting",
  "result",
  "closed",
]);

/** A citizen's proposal, at the level and area where it belongs. */
export const proposals = pgTable(
  "proposals",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** One of the author's home areas, at the level the proposal is for. */
    areaId: integer()
      .notNull()
      .references(() => areas.id),
    category: proposalCategory().notNull(),
    status: proposalStatus().notNull().default("draft"),
    title: text().notNull(),
    /** What the proposal is for, in a few sentences. */
    purpose: text().notNull(),
    /** The full text, which citizens will build on line by line. */
    body: text().notNull(),
    /**
     * How long it runs once published, chosen by the author (7 to 90 days).
     * The end date is set from it on publication.
     */
    durationDays: smallint().notNull(),
    /** Title and purpose in search form (see toSearchText), set on publication. */
    searchText: text().notNull().default(""),
    publishedAt: timestamp({ withTimezone: true }),
    /** When it reached its co-signing threshold; it stays qualified after. */
    qualifiedAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    /** Set when a moderator removed it (see moderation_actions). */
    removedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("proposals_author").on(table.authorId, table.status),
    index("proposals_area").on(table.areaId, table.status, table.endsAt),
    check(
      "proposals_duration_days",
      sql`${table.durationDays} between 7 and 90`,
    ),
  ],
);

/**
 * Who co-signed which proposal, to qualify it. Only the count is shown:
 * co-signers are not listed publicly.
 */
export const proposalCosigners = pgTable(
  "proposal_cosigners",
  {
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.proposalId, table.userId] }),
    index("proposal_cosigners_user").on(table.userId),
  ],
);

/**
 * A point of a proposal that citizens build on during co-writing, such as
 * an article or a measure. Competing subtexts share the same point.
 */
export const proposalPoints = pgTable(
  "proposal_points",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    title: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("proposal_points_proposal").on(table.proposalId)],
);

/**
 * A line a citizen adds to a proposal during co-writing: an article, a
 * measure or a change. Like a proposal, it needs co-signers to qualify.
 */
export const subtexts = pgTable(
  "subtexts",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    pointId: integer()
      .notNull()
      .references(() => proposalPoints.id, { onDelete: "cascade" }),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The text it adds or changes. */
    body: text().notNull(),
    /** Why, in a few sentences. */
    purpose: text().notNull(),
    /** When it reached its co-signing threshold; it stays qualified after. */
    qualifiedAt: timestamp({ withTimezone: true }),
    /** Set when a moderator removed it (see moderation_actions). */
    removedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("subtexts_proposal").on(table.proposalId, table.pointId),
    index("subtexts_author").on(table.authorId),
  ],
);

/** Who co-signed which subtext. Like for proposals, only the count is shown. */
export const subtextCosigners = pgTable(
  "subtext_cosigners",
  {
    subtextId: integer()
      .notNull()
      .references(() => subtexts.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.subtextId, table.userId] }),
    index("subtext_cosigners_user").on(table.userId),
  ],
);

/**
 * A comment on a proposal, or on one of its subtexts when `subtextId` is
 * set. Replies point to the comment they answer; threads have two levels.
 */
export const comments = pgTable(
  "comments",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    subtextId: integer().references(() => subtexts.id, {
      onDelete: "cascade",
    }),
    /** The comment this one answers; always a top-level comment. */
    parentId: integer().references((): AnyPgColumn => comments.id, {
      onDelete: "cascade",
    }),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Set when its author deleted it: the thread stays, the text goes. */
    deletedAt: timestamp({ withTimezone: true }),
    /** Set when a moderator removed it (see moderation_actions). */
    removedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index("comments_target").on(
      table.proposalId,
      table.subtextId,
      table.parentId,
    ),
    index("comments_author").on(table.authorId),
  ],
);

/** Who found which comment helpful. Only the count is shown. */
export const commentUpvotes = pgTable(
  "comment_upvotes",
  {
    commentId: integer()
      .notNull()
      .references(() => comments.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.commentId, table.userId] }),
    index("comment_upvotes_user").on(table.userId),
  ],
);

/** Which side an argument takes. */
export const argumentSide = pgEnum("argument_side", ["pro", "con"]);

/**
 * An argument for or against a proposal, or one of its subtexts when
 * `subtextId` is set. Without sources it shows "source needed".
 */
export const proposalArguments = pgTable(
  "arguments",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    subtextId: integer().references(() => subtexts.id, {
      onDelete: "cascade",
    }),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    side: argumentSide().notNull(),
    /** The claim, in one sentence. */
    claim: text().notNull(),
    /** Why, in a few sentences. */
    body: text().notNull(),
    /** Links backing the claim; its author can add them later. */
    sources: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Set when its author deleted it. */
    deletedAt: timestamp({ withTimezone: true }),
    /** Set when a moderator removed it (see moderation_actions). */
    removedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index("arguments_target").on(table.proposalId, table.subtextId),
    index("arguments_author").on(table.authorId),
  ],
);

/** Who found which argument convincing. Only the count is shown. */
export const argumentUpvotes = pgTable(
  "argument_upvotes",
  {
    argumentId: integer()
      .notNull()
      .references(() => proposalArguments.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.argumentId, table.userId] }),
    index("argument_upvotes_user").on(table.userId),
  ],
);

/**
 * A live debate on a proposal: a scheduled session where people exchange
 * text and images in real time. Its author is the proposal's author.
 */
export const debates = pgTable(
  "debates",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    organizerId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** What the session is about, in one line. */
    topic: text().notNull(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Set when its organizer cancelled it before it started. */
    cancelledAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index("debates_proposal").on(table.proposalId, table.startsAt),
    index("debates_organizer").on(table.organizerId),
  ],
);

/**
 * A message in a live debate: text, an image, or both. An image is stored
 * under `imageKey`, already re-encoded without its metadata.
 */
export const debateMessages = pgTable(
  "debate_messages",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    debateId: integer()
      .notNull()
      .references(() => debates.id, { onDelete: "cascade" }),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text().notNull().default(""),
    imageKey: text(),
    imageWidth: integer(),
    imageHeight: integer(),
    /** What the image shows, for people who can't see it. */
    imageAlt: text(),
    /** Set when a moderator removed it (see moderation_actions). */
    removedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("debate_messages_debate").on(table.debateId, table.id),
    index("debate_messages_author").on(table.authorId),
  ],
);

/**
 * That someone voted on a question, never how: choices are in the ballot
 * box's own database. Only the day is kept, so the time of a vote can't be
 * matched with the ballot box.
 */
export const voteParticipations = pgTable(
  "vote_participations",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** What was voted on, like "proposal:20". */
    question: text().notNull(),
    votedOn: date({ mode: "string" }).notNull(),
    /**
     * Whether their delegate voted for them (after the pilot). Their own
     * vote always replaces their delegate's.
     */
    byDelegate: boolean().notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.question] }),
    index("vote_participations_question").on(table.question),
  ],
);

/**
 * Someone handing their vote to a person they trust (delegation itself
 * comes after the pilot: this is the data model it will use). The database
 * enforces the rules, in migration 0016:
 * - no one delegates to themselves, and each person has at most one
 *   delegation at a time;
 * - a delegate carries at most 10 votes besides their own;
 * - votes can't be passed on: a delegate can't delegate, and someone who
 *   delegated can't carry votes.
 * Ending a delegation sets `endedAt`; rows are kept so people can see who
 * voted for them, and when.
 */
export const delegations = pgTable(
  "delegations",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    delegatorId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    delegateId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check(
      "delegations_not_self",
      sql`${table.delegatorId} <> ${table.delegateId}`,
    ),
    uniqueIndex("delegations_one_active")
      .on(table.delegatorId)
      .where(sql`${table.endedAt} is null`),
    index("delegations_delegate")
      .on(table.delegateId)
      .where(sql`${table.endedAt} is null`),
  ],
);

/** What a vote decided. */
export const voteOutcome = pgEnum("vote_outcome", [
  "adopted",
  "rejected",
  "beaten",
]);

/**
 * The results of a vote, frozen when it is over (see src/db/results.ts): the
 * final vote of a proposal, or one of its subtexts. Never changed after.
 */
export const voteResults = pgTable(
  "vote_results",
  {
    /** Like "proposal:20" or "subtext:7", as in the ballot box. */
    question: text().primaryKey(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    frozenAt: timestamp({ withTimezone: true }).notNull(),
    /** People who could vote when it closed, for the turnout. */
    eligible: integer().notNull(),
    forCount: integer().notNull(),
    againstCount: integer().notNull(),
    abstainCount: integer().notNull(),
    outcome: voteOutcome().notNull(),
    /** The hash of the whole set of ballots (see publishedBallots). */
    setHash: text().notNull(),
    /** Every verification code hash, so voters can find theirs. */
    receiptHashes: jsonb().$type<string[]>().notNull(),
    /** Results by sub-area, or null when there is no breakdown to show. */
    breakdown: jsonb().$type<Breakdown>(),
  },
  (table) => [index("vote_results_proposal").on(table.proposalId)],
);

/**
 * People who moderate an area: the content of proposals in that area or
 * inside it. Task 22 adds signing up; until then they are added by hand
 * (scripts/add-moderator.mts). Public pages name them only by number.
 */
export const moderators = pgTable(
  "moderators",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    areaId: integer()
      .notNull()
      .references(() => areas.id),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("moderators_one_active")
      .on(table.userId, table.areaId)
      .where(sql`${table.endedAt} is null`),
  ],
);

/** What can be reported and moderated. */
export const moderationTarget = pgEnum("moderation_target", [
  "proposal",
  "subtext",
  "comment",
  "argument",
  "debateMessage",
]);

/** What a moderator decided about reported content. */
export const moderationDecision = pgEnum("moderation_decision", [
  "removed",
  "kept",
]);

/**
 * A public moderation decision. Every one cites a rule of the rulebook and
 * gives a reason, shown in the public log. The removed text itself is
 * never shown there.
 */
export const moderationActions = pgTable(
  "moderation_actions",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    moderatorId: integer()
      .notNull()
      .references(() => moderators.id),
    targetKind: moderationTarget().notNull(),
    targetId: integer().notNull(),
    /** The proposal the content belongs to, for links and areas. */
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    decision: moderationDecision().notNull(),
    ruleNumber: smallint()
      .notNull()
      .references(() => rulebookRules.number),
    reason: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("moderation_actions_created").on(table.createdAt),
    index("moderation_actions_target").on(table.targetKind, table.targetId),
  ],
);

/**
 * Someone reporting content for breaking a rule. Reports stay private; the
 * decision that resolves them goes to the public log.
 */
export const reports = pgTable(
  "reports",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    targetKind: moderationTarget().notNull(),
    targetId: integer().notNull(),
    proposalId: integer()
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    reporterId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ruleNumber: smallint()
      .notNull()
      .references(() => rulebookRules.number),
    /** What the reporter adds, for moderators only. */
    details: text().notNull().default(""),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** The decision that settled it, once a moderator decided. */
    actionId: integer().references(() => moderationActions.id),
  },
  (table) => [
    uniqueIndex("reports_one_open")
      .on(table.targetKind, table.targetId, table.reporterId)
      .where(sql`${table.actionId} is null`),
    index("reports_open")
      .on(table.proposalId)
      .where(sql`${table.actionId} is null`),
  ],
);

/** Where a moderator application stands. */
export const applicationStatus = pgEnum("moderator_application_status", [
  "pending",
  "approved",
  "rejected",
]);

/**
 * Someone applying to moderate an area. During the pilot, the team checks
 * their identity by hand (by video call or in person) before approving:
 * no identity document is ever uploaded or stored.
 */
export const moderatorApplications = pgTable(
  "moderator_applications",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    areaId: integer()
      .notNull()
      .references(() => areas.id),
    /** Why they want to moderate, for the team. */
    motivation: text().notNull(),
    rulebookAcceptedAt: timestamp({ withTimezone: true }).notNull(),
    status: applicationStatus().notNull().default("pending"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex("moderator_applications_one_pending")
      .on(table.userId)
      .where(sql`${table.status} = 'pending'`),
  ],
);

/** What an appeal panel decided. */
export const appealOutcome = pgEnum("appeal_outcome", ["upheld", "reversed"]);

/**
 * Someone contesting a moderation decision. A panel of other moderators,
 * picked at random, upholds or reverses it. One appeal per decision.
 */
export const appeals = pgTable("appeals", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  actionId: integer()
    .notNull()
    .unique()
    .references(() => moderationActions.id, { onDelete: "cascade" }),
  contesterId: text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Why, shown to the panel only. */
  reason: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  outcome: appealOutcome(),
  decidedAt: timestamp({ withTimezone: true }),
});

/** The moderators on an appeal's panel, and their votes. */
export const appealPanelists = pgTable(
  "appeal_panelists",
  {
    appealId: integer()
      .notNull()
      .references(() => appeals.id, { onDelete: "cascade" }),
    moderatorId: integer()
      .notNull()
      .references(() => moderators.id),
    vote: appealOutcome(),
    votedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.appealId, table.moderatorId] }),
    index("appeal_panelists_moderator").on(table.moderatorId),
  ],
);

/** What a removal vote decided. */
export const removalOutcome = pgEnum("removal_outcome", ["removed", "kept"]);

/**
 * A vote among moderators on relieving one of them of their role, called
 * by another moderator after one of their decisions was contested.
 */
export const removalVotes = pgTable(
  "removal_votes",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    /** The moderator concerned. */
    moderatorId: integer()
      .notNull()
      .references(() => moderators.id),
    appealId: integer()
      .notNull()
      .references(() => appeals.id, { onDelete: "cascade" }),
    calledById: integer()
      .notNull()
      .references(() => moderators.id),
    /** Why it was called; public. */
    reason: text().notNull(),
    /** What the moderator concerned says before the vote; public. */
    statement: text().notNull().default(""),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    closesAt: timestamp({ withTimezone: true }).notNull(),
    outcome: removalOutcome(),
    yesCount: integer(),
    noCount: integer(),
  },
  (table) => [
    uniqueIndex("removal_votes_one_open")
      .on(table.moderatorId)
      .where(sql`${table.outcome} is null`),
  ],
);

/**
 * Each moderator's vote in a removal vote. Only the counts are published;
 * the rows stop anyone voting twice.
 */
export const removalBallots = pgTable(
  "removal_ballots",
  {
    voteId: integer()
      .notNull()
      .references(() => removalVotes.id, { onDelete: "cascade" }),
    moderatorId: integer()
      .notNull()
      .references(() => moderators.id),
    yes: boolean().notNull(),
  },
  (table) => [primaryKey({ columns: [table.voteId, table.moderatorId] })],
);
