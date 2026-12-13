import { describe, expect, it } from "vitest";

import {
  appealDecision,
  isReportableRule,
  parseTarget,
  pickAtRandom,
  removalDecision,
  validateDecision,
} from "./moderation";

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

describe("appeals and removal votes", () => {
  it("decides an appeal by majority of its panel", () => {
    expect(appealDecision(["upheld", null, null])).toBeNull();
    expect(appealDecision(["upheld", "reversed", null])).toBeNull();
    expect(appealDecision(["reversed", "reversed", null])).toBe("reversed");
    expect(appealDecision(["upheld"])).toBe("upheld");
    expect(appealDecision([])).toBeNull();
  });

  it("removes with at least half yes and at least 3 voters", () => {
    expect(removalDecision(15, 15)).toBe("removed");
    expect(removalDecision(14, 16)).toBe("kept");
    expect(removalDecision(2, 0)).toBe("kept");
    expect(removalDecision(2, 1)).toBe("removed");
  });

  it("picks a panel at random, without repeats", () => {
    const picked = pickAtRandom([1, 2, 3, 4, 5], 3);
    expect(new Set(picked).size).toBe(3);
    expect(pickAtRandom([1, 2], 3)).toHaveLength(2);
  });
});
