/** The choices on every vote, in the order they are shown. */
export const VOTE_CHOICES = ["for", "against", "abstain"] as const;
export type VoteChoice = (typeof VOTE_CHOICES)[number];

export type Tally = Record<VoteChoice, number>;

/** What became of a subtext once its vote closed. */
export type SubtextOutcome = "adopted" | "rejected" | "beaten";

/**
 * Decides which subtexts of one point join the text. A subtext needs more
 * For than Against votes; among those, the one with the most For votes
 * wins, then the widest margin, then the one filed first (lowest id). The
 * others that passed are beaten.
 */
export function pointOutcomes(
  subtexts: { id: number; tally: Tally }[],
): Map<number, SubtextOutcome> {
  const passed = subtexts
    .filter(({ tally }) => tally.for > tally.against)
    .sort(
      (a, b) =>
        b.tally.for - a.tally.for ||
        b.tally.for - b.tally.against - (a.tally.for - a.tally.against) ||
        a.id - b.id,
    );
  const winner = passed[0]?.id;
  return new Map(
    subtexts.map(({ id, tally }) => [
      id,
      id === winner
        ? "adopted"
        : tally.for > tally.against
          ? "beaten"
          : "rejected",
    ]),
  );
}
