import { and, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";

import { FINAL_VOTE_DAYS } from "@/lib/lifecycle";

import { db } from "./index";
import { proposals } from "./schema";

/**
 * Moves published proposals to the stage they should be in at `now`:
 *
 * 1. framing → building, once the proposal has qualified;
 * 2. framing or building → final vote, when the final vote opens, if it
 *    qualified; otherwise it is closed;
 * 3. final vote → result, at the end date.
 *
 * Safe to run as often as needed, and catches up after a pause. Returns the
 * ids of the proposals that changed. `only` limits it to some proposals.
 */
export async function advanceProposals(
  now = new Date(),
  { only }: { only?: number[] } = {},
) {
  return db.transaction(async (tx) => {
    const changed = new Set<number>();
    const note = (rows: { id: number }[]) =>
      rows.forEach(({ id }) => changed.add(id));
    const voteOpens = sql`${proposals.endsAt} - make_interval(days => ${FINAL_VOTE_DAYS})`;
    const returning = { id: proposals.id };
    const scope = only ? inArray(proposals.id, only) : undefined;

    note(
      await tx
        .update(proposals)
        .set({ status: "building", updatedAt: now })
        .where(
          and(
            scope,
            eq(proposals.status, "framing"),
            isNotNull(proposals.qualifiedAt),
          ),
        )
        .returning(returning),
    );

    const voteOpen = and(
      scope,
      inArray(proposals.status, ["framing", "building"]),
      sql`${voteOpens} <= ${now.toISOString()}::timestamptz`,
    );
    note(
      await tx
        .update(proposals)
        .set({ status: "voting", updatedAt: now })
        .where(and(voteOpen, isNotNull(proposals.qualifiedAt)))
        .returning(returning),
    );
    note(
      await tx
        .update(proposals)
        .set({ status: "closed", updatedAt: now })
        .where(and(voteOpen, isNull(proposals.qualifiedAt)))
        .returning(returning),
    );

    note(
      await tx
        .update(proposals)
        .set({ status: "result", updatedAt: now })
        .where(
          and(
            scope,
            eq(proposals.status, "voting"),
            lte(proposals.endsAt, now),
          ),
        )
        .returning(returning),
    );

    return [...changed];
  });
}
