import { cacheLife, cacheTag } from "next/cache";

import { getPublishedProposal } from "@/db/proposals";
import { getResults } from "@/db/results";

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

/**
 * A proposal's frozen results. They never change once frozen; the
 * lifecycle engine clears the entry when it freezes them.
 */
export async function getCachedResults(id: number) {
  "use cache";
  cacheTag(`proposal:${id}`);
  cacheLife("hours");
  return getResults(id);
}
