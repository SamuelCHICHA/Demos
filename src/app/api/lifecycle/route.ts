import { timingSafeEqual } from "node:crypto";

import { revalidateTag } from "next/cache";

import { advanceProposals } from "@/db/lifecycle";
import { closeDueRemovalVotes } from "@/db/moderators";
import { freezePendingResults } from "@/db/results";

/** Whether the request carries the scheduler's secret. */
function isScheduler(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Moves proposals to their next stage when it is time. Called every minute
 * by the scheduler (see src/instrumentation.ts), or by an outside cron job.
 */
export async function POST(request: Request) {
  if (!isScheduler(request)) {
    return new Response(null, { status: 401 });
  }
  const changed = await advanceProposals();
  // Votes that just ended, or that a pause left without results.
  const frozen = await freezePendingResults();
  // Removal votes among moderators whose time is up.
  const closedVotes = await closeDueRemovalVotes();
  // Their pages show the stage and results: serve them fresh from now on.
  for (const id of new Set([...changed, ...frozen])) {
    revalidateTag(`proposal:${id}`, { expire: 0 });
  }
  return Response.json({
    changed: changed.length,
    frozen: frozen.length,
    removalVotes: closedVotes.length,
  });
}
