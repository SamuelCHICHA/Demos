import { cacheLife, cacheTag } from "next/cache";

import { getPublishedProposal } from "@/db/proposals";

/**
 * A published proposal, cached because it is read far more often than it
 * changes. Publishing clears the entry (see publishDraftAction).
 */
export async function getCachedProposal(id: number) {
  "use cache";
  cacheTag(`proposal:${id}`);
  cacheLife("hours");
  return getPublishedProposal(id);
}
