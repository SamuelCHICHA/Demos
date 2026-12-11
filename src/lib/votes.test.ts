import { describe, expect, it } from "vitest";

import { pointOutcomes } from "./votes";

const tally = (yes: number, no: number, abstain = 0) => ({
  for: yes,
  against: no,
  abstain,
});

describe("pointOutcomes", () => {
  it("adopts the subtext with the most For votes among those that passed", () => {
    expect(
      Object.fromEntries(
        pointOutcomes([
          { id: 1, tally: tally(10, 4) },
          { id: 2, tally: tally(12, 11) },
          { id: 3, tally: tally(3, 9, 20) },
        ]),
      ),
    ).toEqual({ 1: "beaten", 2: "adopted", 3: "rejected" });
  });

  it("needs more For than Against", () => {
    expect(
      Object.fromEntries(pointOutcomes([{ id: 1, tally: tally(5, 5) }])),
    ).toEqual({ 1: "rejected" });
  });

  it("breaks ties by margin, then by who filed first", () => {
    expect(
      Object.fromEntries(
        pointOutcomes([
          { id: 7, tally: tally(10, 2) },
          { id: 4, tally: tally(10, 6) },
        ]),
      ),
    ).toEqual({ 7: "adopted", 4: "beaten" });
    expect(
      Object.fromEntries(
        pointOutcomes([
          { id: 7, tally: tally(10, 2) },
          { id: 4, tally: tally(10, 2) },
        ]),
      ),
    ).toEqual({ 7: "beaten", 4: "adopted" });
  });
});
