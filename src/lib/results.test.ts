import { describe, expect, it } from "vitest";

import { breakdown, proposalOutcome } from "./results";

const t = (f: number, a: number, ab = 0) => ({
  for: f,
  against: a,
  abstain: ab,
});

describe("breakdown by sub-area", () => {
  it("shows sub-areas with enough voters and merges the rest", () => {
    expect(
      breakdown([
        { areaId: 1, name: "Île-de-France", tally: t(20, 5) },
        { areaId: 2, name: "Bretagne", tally: t(6, 6) },
        { areaId: 3, name: "Corse", tally: t(3, 1) },
        { areaId: 4, name: "Normandie", tally: t(4, 2) },
      ]),
    ).toEqual({
      areas: [
        { areaId: 2, name: "Bretagne", tally: t(6, 6) },
        { areaId: 1, name: "Île-de-France", tally: t(20, 5) },
      ],
      others: t(7, 3),
    });
  });

  it("never leaves a small group that subtraction would reveal", () => {
    expect(
      breakdown([
        { areaId: 1, name: "Île-de-France", tally: t(20, 5) },
        { areaId: 2, name: "Bretagne", tally: t(6, 6) },
        { areaId: 3, name: "Corse", tally: t(1, 1, 1) },
      ]),
    ).toEqual({
      areas: [{ areaId: 1, name: "Île-de-France", tally: t(20, 5) }],
      others: t(7, 7, 1),
    });
    expect(
      breakdown([
        { areaId: 1, name: "Île-de-France", tally: t(20, 5) },
        { areaId: 3, name: "Corse", tally: t(2, 1) },
      ]),
    ).toBeNull();
  });

  it("shows nothing for a vote with no sub-areas", () => {
    expect(breakdown([{ areaId: null, name: "", tally: t(30, 4) }])).toBeNull();
  });

  it("adopts a proposal with more For than Against", () => {
    expect(proposalOutcome(t(5, 4, 10))).toBe("adopted");
    expect(proposalOutcome(t(4, 4))).toBe("rejected");
  });
});
