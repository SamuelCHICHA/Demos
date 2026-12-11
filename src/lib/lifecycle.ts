/** The final vote takes the last days before a proposal's end date. */
export const FINAL_VOTE_DAYS = 7;

const DAY = 86_400_000;

/** When the final vote of a proposal ending at `endsAt` opens. */
export function finalVoteOpensAt(endsAt: Date) {
  return new Date(endsAt.getTime() - FINAL_VOTE_DAYS * DAY);
}
