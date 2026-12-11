import type { Tally } from "./votes";

/**
 * A sub-area is shown in the breakdown of results only when at least this
 * many people voted there, so no one's vote can be guessed from it.
 */
export const MIN_SUB_AREA_VOTERS = 10;

export const voterCount = (tally: Tally) =>
  tally.for + tally.against + tally.abstain;

export type SubAreaResult = { areaId: number; name: string; tally: Tally };

export type Breakdown = {
  /** Sub-areas with enough voters, by name. */
  areas: SubAreaResult[];
  /** The other voters together, or null when there are none. */
  others: Tally | null;
};

const add = (a: Tally, b: Tally): Tally => ({
  for: a.for + b.for,
  against: a.against + b.against,
  abstain: a.abstain + b.abstain,
});

/**
 * The breakdown of results by sub-area. Sub-areas with fewer than `min`
 * voters, and voters with no known sub-area, are merged into "others". When
 * "others" would itself be under `min`, the smallest shown sub-areas join
 * it, since its counts could otherwise be found by subtraction. Returns null
 * when nothing can be shown.
 */
export function breakdown(
  rows: { areaId: number | null; name: string; tally: Tally }[],
  min = MIN_SUB_AREA_VOTERS,
): Breakdown | null {
  const empty: Tally = { for: 0, against: 0, abstain: 0 };
  const shown: SubAreaResult[] = [];
  let others = empty;
  for (const row of rows) {
    if (row.areaId !== null && voterCount(row.tally) >= min) {
      shown.push({ areaId: row.areaId, name: row.name, tally: row.tally });
    } else {
      others = add(others, row.tally);
    }
  }
  shown.sort((a, b) => voterCount(a.tally) - voterCount(b.tally));
  while (
    shown.length > 0 &&
    voterCount(others) > 0 &&
    voterCount(others) < min
  ) {
    others = add(others, shown.shift()!.tally);
  }
  // A single sub-area is the whole area: nothing to break down.
  if (shown.length === 0 || (shown.length === 1 && voterCount(others) === 0)) {
    return null;
  }
  return {
    areas: shown.sort((a, b) => a.name.localeCompare(b.name, "fr")),
    others: voterCount(others) > 0 ? others : null,
  };
}

/** A proposal is adopted with more For than Against votes. */
export const proposalOutcome = (tally: Tally) =>
  tally.for > tally.against ? "adopted" : "rejected";
