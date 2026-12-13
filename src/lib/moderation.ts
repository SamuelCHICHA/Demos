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
