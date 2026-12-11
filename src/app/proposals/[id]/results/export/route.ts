import { getTranslations } from "next-intl/server";

import { getPublishedProposal } from "@/db/proposals";
import { getResults } from "@/db/results";

/** One CSV cell, quoted, and never read as a formula by a spreadsheet. */
function cell(value: string | number) {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/**
 * A proposal's frozen results, to download: `?format=csv` for the counts,
 * `?format=json` for the counts and every verification code hash.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/proposals/[id]/results/export">,
) {
  const { id } = await params;
  const proposal = /^\d{1,9}$/.test(id)
    ? await getPublishedProposal(Number(id))
    : null;
  const results = proposal ? await getResults(proposal.id) : null;
  if (!proposal || !results) return new Response(null, { status: 404 });
  const { final } = results;
  const format = new URL(request.url).searchParams.get("format");
  const name = `demos-resultats-${proposal.id}`;
  const headers = { "cache-control": "public, max-age=3600" };

  if (format === "csv") {
    const t = await getTranslations("Results.csv");
    const rows: (string | number)[][] = [
      [
        t("vote"),
        t("area"),
        t("for"),
        t("against"),
        t("abstain"),
        t("outcome"),
        t("eligible"),
      ],
      [
        t("final"),
        t("all"),
        final.tally.for,
        final.tally.against,
        final.tally.abstain,
        t(`outcomes.${final.outcome}`),
        final.eligible,
      ],
      ...(final.breakdown?.areas ?? []).map((area) => [
        t("final"),
        area.name,
        area.tally.for,
        area.tally.against,
        area.tally.abstain,
        "",
        "",
      ]),
      ...(final.breakdown?.others
        ? [
            [
              t("final"),
              (await getTranslations("Results"))("others"),
              final.breakdown.others.for,
              final.breakdown.others.against,
              final.breakdown.others.abstain,
              "",
              "",
            ],
          ]
        : []),
      ...results.subtexts.map((subtext) => [
        t("subtext", { id: subtext.id }),
        t("all"),
        subtext.tally.for,
        subtext.tally.against,
        subtext.tally.abstain,
        t(`outcomes.${subtext.outcome}`),
        final.eligible,
      ]),
    ];
    const body = rows.map((row) => row.map(cell).join(",")).join("\r\n");
    return new Response(`﻿${body}\r\n`, {
      headers: {
        ...headers,
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${name}.csv"`,
      },
    });
  }

  return Response.json(
    {
      proposal: {
        id: proposal.id,
        title: proposal.title,
        area: proposal.areaName,
        url: `/proposals/${proposal.id}`,
      },
      frozenAt: final.frozenAt,
      finalVote: {
        eligible: final.eligible,
        ...final.tally,
        outcome: final.outcome,
        breakdown: final.breakdown,
        setHash: final.setHash,
        receiptHashes: final.receiptHashes,
      },
      subtexts: results.subtexts.map((subtext) => ({
        id: subtext.id,
        text: subtext.body,
        ...subtext.tally,
        outcome: subtext.outcome,
        setHash: subtext.setHash,
        receiptHashes: subtext.receiptHashes,
      })),
      hashes:
        'receiptHashes: SHA-256 of each verification code, in capitals without dashes. setHash: SHA-256 of every ballot as "<receiptHash> <choice>\\n", sorted by receiptHash.',
    },
    {
      headers: {
        ...headers,
        "content-disposition": `attachment; filename="${name}.json"`,
      },
    },
  );
}
