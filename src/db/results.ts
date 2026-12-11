import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import {
  forgetSubAreas,
  hashReceipt,
  publishedBallots,
  tally,
  tallyBySubArea,
} from "@/ballot-box/ballot-box";
import { breakdown, proposalOutcome } from "@/lib/results";
import type { Tally } from "@/lib/votes";

import { countRegisteredPeople } from "./cosigning";
import { db } from "./index";
import { areas, proposals, subtexts, voteResults } from "./schema";
import { getSubtextResults, questionOf } from "./votes";

/**
 * Freezes the results of a proposal whose vote is over: its final vote and
 * the subtexts put to the vote. They are stored once and never change, and
 * where voters live is then erased from the ballots. Does nothing if they
 * are already frozen, or the proposal is not at the result stage.
 */
export async function freezeResults(proposalId: number, now = new Date()) {
  const [proposal] = await db
    .select({ status: proposals.status, areaId: proposals.areaId })
    .from(proposals)
    .where(eq(proposals.id, proposalId));
  if (proposal?.status !== "result") return false;
  const finalQuestion = questionOf({ kind: "proposal", id: proposalId });
  const [done] = await db
    .select({ question: voteResults.question })
    .from(voteResults)
    .where(eq(voteResults.question, finalQuestion));
  if (done) return false;

  const eligible = await countRegisteredPeople(proposal.areaId);
  const final = await tally(finalQuestion);
  const bySubArea = await tallyBySubArea(finalQuestion);
  const known = [...bySubArea.keys()].filter((id) => id !== null);
  const names = new Map(
    known.length
      ? (
          await db
            .select({ id: areas.id, name: areas.name })
            .from(areas)
            .where(inArray(areas.id, known))
        ).map((area) => [area.id, area.name])
      : [],
  );
  const subtextResults = await getSubtextResults(proposalId, now);

  const row = async (
    question: string,
    counts: Tally,
    outcome: "adopted" | "rejected" | "beaten",
  ) => {
    const { receiptHashes, setHash } = await publishedBallots(question);
    return {
      question,
      proposalId,
      frozenAt: now,
      eligible,
      forCount: counts.for,
      againstCount: counts.against,
      abstainCount: counts.abstain,
      outcome,
      setHash,
      receiptHashes,
    };
  };
  const rows = [
    ...(await Promise.all(
      [...subtextResults].map(([id, result]) =>
        row(questionOf({ kind: "subtext", id }), result.tally, result.outcome),
      ),
    )),
    {
      ...(await row(finalQuestion, final, proposalOutcome(final))),
      breakdown: breakdown(
        [...bySubArea].map(([areaId, counts]) => ({
          areaId,
          name: (areaId !== null && names.get(areaId)) || "",
          tally: counts,
        })),
      ),
    },
  ];
  await db.insert(voteResults).values(rows).onConflictDoNothing();
  for (const { question } of rows) await forgetSubAreas(question);
  return true;
}

/**
 * Freezes the results of every proposal at the result stage that has none
 * yet. Run by the lifecycle engine. Returns the ids of those it froze.
 */
export async function freezePendingResults(
  now = new Date(),
  { only }: { only?: number[] } = {},
) {
  const pending = await db
    .select({ id: proposals.id })
    .from(proposals)
    .leftJoin(
      voteResults,
      eq(voteResults.question, sql`'proposal:' || ${proposals.id}`),
    )
    .where(
      and(
        only ? inArray(proposals.id, only) : undefined,
        eq(proposals.status, "result"),
        isNull(voteResults.question),
      ),
    );
  const frozen: number[] = [];
  for (const { id } of pending) {
    if (await freezeResults(id, now)) frozen.push(id);
  }
  return frozen;
}

type FrozenRow = typeof voteResults.$inferSelect;

const tallyOf = (row: FrozenRow): Tally => ({
  for: row.forCount,
  against: row.againstCount,
  abstain: row.abstainCount,
});

export type FinalResult = {
  frozenAt: Date;
  eligible: number;
  tally: Tally;
  outcome: FrozenRow["outcome"];
  setHash: string;
  receiptHashes: string[];
  breakdown: FrozenRow["breakdown"];
};

export type SubtextFrozenResult = {
  id: number;
  pointId: number;
  body: string;
  tally: Tally;
  outcome: FrozenRow["outcome"];
  setHash: string;
  receiptHashes: string[];
};

/** A proposal's frozen results, or null before they are frozen. */
export async function getResults(proposalId: number): Promise<{
  final: FinalResult;
  subtexts: SubtextFrozenResult[];
} | null> {
  const rows = await db
    .select()
    .from(voteResults)
    .where(eq(voteResults.proposalId, proposalId));
  const finalRow = rows.find(
    (row) => row.question === questionOf({ kind: "proposal", id: proposalId }),
  );
  if (!finalRow) return null;
  const subtextRows = new Map(
    rows
      .filter((row) => row.question.startsWith("subtext:"))
      .map((row) => [Number(row.question.slice("subtext:".length)), row]),
  );
  const texts = subtextRows.size
    ? await db
        .select({
          id: subtexts.id,
          pointId: subtexts.pointId,
          body: subtexts.body,
        })
        .from(subtexts)
        .where(inArray(subtexts.id, [...subtextRows.keys()]))
        .orderBy(asc(subtexts.pointId), asc(subtexts.id))
    : [];
  return {
    final: {
      frozenAt: finalRow.frozenAt,
      eligible: finalRow.eligible,
      tally: tallyOf(finalRow),
      outcome: finalRow.outcome,
      setHash: finalRow.setHash,
      receiptHashes: finalRow.receiptHashes,
      breakdown: finalRow.breakdown,
    },
    subtexts: texts.map((text) => {
      const row = subtextRows.get(text.id)!;
      return {
        ...text,
        tally: tallyOf(row),
        outcome: row.outcome,
        setHash: row.setHash,
        receiptHashes: row.receiptHashes,
      };
    }),
  };
}

/**
 * Which of a proposal's votes a verification code was counted in: the
 * final vote, or a subtext's id. Null when it is in none of them.
 */
export async function findReceipt(proposalId: number, receipt: string) {
  const hash = hashReceipt(receipt);
  const [row] = await db
    .select({ question: voteResults.question })
    .from(voteResults)
    .where(
      and(
        eq(voteResults.proposalId, proposalId),
        sql`${voteResults.receiptHashes} ? ${hash}`,
      ),
    );
  return row?.question ?? null;
}
