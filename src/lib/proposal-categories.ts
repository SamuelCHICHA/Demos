/** What a proposal can be about, to filter the feeds. Labels are in fr.json. */
export const PROPOSAL_CATEGORIES = [
  "environment",
  "mobility",
  "housing",
  "health",
  "education",
  "culture",
  "economy",
  "solidarity",
  "safety",
  "democracy",
  "publicServices",
  "other",
] as const;

export type ProposalCategory = (typeof PROPOSAL_CATEGORIES)[number];
