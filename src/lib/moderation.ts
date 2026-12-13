/** What can be reported and moderated. */
export const MODERATION_TARGETS = [
  "proposal",
  "subtext",
  "comment",
  "argument",
  "debateMessage",
] as const;
export type ModerationTarget = (typeof MODERATION_TARGETS)[number];

export type TargetRef = { kind: ModerationTarget; id: number };

/**
 * The rule about sources (3): a claim without a source gets a label and can
 * be answered, but it is never removed for that alone, so it can't be
 * reported or cited for a removal.
 */
export const SOURCE_RULE = 3;

export const isReportableRule = (rule: number, rules: number[]) =>
  rules.includes(rule) && rule !== SOURCE_RULE;

export const MODERATION_LIMITS = {
  details: 500,
  reasonMin: 10,
  reasonMax: 500,
} as const;

/** Reads a target from a URL or a form, like "comment" and "12". */
export function parseTarget(kind: unknown, id: unknown): TargetRef | null {
  const text = String(id ?? "");
  if (
    !(MODERATION_TARGETS as readonly unknown[]).includes(kind) ||
    !/^\d{1,9}$/.test(text)
  ) {
    return null;
  }
  return { kind: kind as ModerationTarget, id: Number(text) };
}

export type DecisionError = "rule" | "reasonShort" | "reasonLong" | "decision";

/** Checks a moderator's decision before it is saved. */
export function validateDecision(input: {
  decision: string;
  rule: number;
  reason: string;
  rules: number[];
}): DecisionError | null {
  if (input.decision !== "removed" && input.decision !== "kept") {
    return "decision";
  }
  if (!isReportableRule(input.rule, input.rules)) return "rule";
  const reason = input.reason.trim();
  if (reason.length < MODERATION_LIMITS.reasonMin) return "reasonShort";
  if (reason.length > MODERATION_LIMITS.reasonMax) return "reasonLong";
  return null;
}

/** How many moderators judge an appeal. */
export const APPEAL_PANEL_SIZE = 3;

/**
 * What an appeal panel decided, once a majority of its members agree.
 * Null while no majority is reached.
 */
export function appealDecision(
  votes: ("upheld" | "reversed" | null)[],
): "upheld" | "reversed" | null {
  const majority = Math.floor(votes.length / 2) + 1;
  if (votes.length === 0) return null;
  for (const outcome of ["upheld", "reversed"] as const) {
    if (votes.filter((vote) => vote === outcome).length >= majority) {
      return outcome;
    }
  }
  return null;
}

/** A removal vote needs at least this many voters to count. */
export const REMOVAL_MIN_VOTERS = 3;
/** How long a removal vote stays open. */
export const REMOVAL_VOTE_DAYS = 7;

/**
 * A moderator is relieved of their role if at least half of the moderators
 * who voted say yes, and at least 3 voted.
 */
export function removalDecision(yes: number, no: number) {
  const total = yes + no;
  return total >= REMOVAL_MIN_VOTERS && yes * 2 >= total ? "removed" : "kept";
}

/** Picks `size` items at random, each with the same chance. */
export function pickAtRandom<T>(
  items: T[],
  size: number,
  random: () => number = Math.random,
) {
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, size);
}

export const APPLICATION_LIMITS = { motivationMin: 30, motivationMax: 1000 };
export const TEXT_LIMITS = { min: 10, max: 1000 };
