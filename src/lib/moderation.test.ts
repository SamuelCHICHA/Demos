import { describe, expect, it } from "vitest";

import { isReportableRule, parseTarget, validateDecision } from "./moderation";

const rules = [1, 2, 3, 4, 5, 6, 7, 8];

describe("moderation rules", () => {
  it("never lets the source rule remove anything", () => {
    expect(isReportableRule(1, rules)).toBe(true);
    expect(isReportableRule(3, rules)).toBe(false);
    expect(isReportableRule(9, rules)).toBe(false);
  });

  it("reads targets from URLs and forms", () => {
    expect(parseTarget("comment", "12")).toEqual({ kind: "comment", id: 12 });
    expect(parseTarget("user", "12")).toBeNull();
    expect(parseTarget("comment", "1e3")).toBeNull();
  });

  it("asks every decision for a rule and a public reason", () => {
    const ok = {
      decision: "removed",
      rule: 1,
      reason: "Injure envers un autre participant.",
      rules,
    };
    expect(validateDecision(ok)).toBeNull();
    expect(validateDecision({ ...ok, decision: "deleted" })).toBe("decision");
    expect(validateDecision({ ...ok, rule: 3 })).toBe("rule");
    expect(validateDecision({ ...ok, reason: " court " })).toBe("reasonShort");
    expect(validateDecision({ ...ok, reason: "x".repeat(501) })).toBe(
      "reasonLong",
    );
  });
});
