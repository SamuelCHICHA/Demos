import { io } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { isCoWritingOpen } from "@/db/cosigning";
import { getSubtextFormData, listPoints } from "@/db/subtexts";
import { getSubtextResults } from "@/db/votes";
import { finalVoteOpensAt } from "@/lib/lifecycle";

/** A subtext's text, cut to a preview length. */
function excerpt(text: string, max = 280) {
  return text.length <= max ? text : `${text.slice(0, max).trimEnd()}…`;
}

/**
 * The proposal's subtexts, grouped by point, with a link to add one while
 * co-writing is open. Never cached: put it inside Suspense.
 */
export async function SubtextList({ proposalId }: { proposalId: number }) {
  // Whether co-writing is open depends on the time of the request.
  await io();
  const now = new Date();
  const [data, points, results, t, tPage, tVotes] = await Promise.all([
    getSubtextFormData(proposalId),
    listPoints(proposalId),
    getSubtextResults(proposalId, now),
    getTranslations("ProposalPage.subtexts"),
    getTranslations("ProposalPage"),
    getTranslations("Votes"),
  ]);
  if (!data || data.proposal.status === "closed") return null;
  const { status } = data.proposal;
  const open = isCoWritingOpen(data.proposal, now);
  const votesClose = data.proposal.endsAt
    ? finalVoteOpensAt(data.proposal.endsAt)
    : null;

  return (
    <section
      aria-labelledby="titre-amendements"
      className="flex flex-col gap-4"
    >
      <h2 id="titre-amendements" className="text-xl font-semibold">
        {t("title")}
      </h2>
      {status === "framing" ? (
        <p className="text-pretty">{t("notYet")}</p>
      ) : (
        <>
          <p className="text-muted text-pretty">
            {open ? t("intro") : t("closed")}
          </p>
          {open && (
            <Link
              href={`/proposals/${proposalId}/subtexts/new`}
              className="self-start rounded-md border border-current px-4 py-2.5 font-medium"
            >
              {t("add")}
            </Link>
          )}
          {points.length === 0 ? (
            <p>{t("none")}</p>
          ) : (
            points.map((point) => (
              <section
                key={point.id}
                aria-labelledby={`point-${point.id}`}
                className="flex flex-col gap-3"
              >
                <h3 id={`point-${point.id}`} className="text-lg font-semibold">
                  {t("point", { title: point.title })}
                </h3>
                <ol className="flex flex-col gap-3">
                  {point.subtexts.map((subtext) => (
                    <li
                      key={subtext.id}
                      className="flex flex-col gap-1 rounded-md border border-current/30 p-4"
                    >
                      <p className="text-pretty whitespace-pre-line">
                        {excerpt(subtext.body)}
                      </p>
                      <p className="text-muted text-sm">
                        {t("summary", {
                          author:
                            subtext.authorName || tPage("anonymousAuthor"),
                          count: subtext.cosigners,
                        })}
                        {subtext.qualified && !results.has(subtext.id) && (
                          <>
                            {" · "}
                            <strong className="font-medium">
                              {open && votesClose
                                ? tVotes("votingUntil", { date: votesClose })
                                : t("qualified")}
                            </strong>
                          </>
                        )}
                      </p>
                      {results.has(subtext.id) && (
                        <p className="font-medium">
                          {tVotes("outcomeDetail", {
                            outcome: tVotes(
                              `outcomes.${results.get(subtext.id)!.outcome}`,
                            ),
                            ...results.get(subtext.id)!.tally,
                          })}
                        </p>
                      )}
                      <Link
                        href={`/proposals/${proposalId}/subtexts/${subtext.id}`}
                        className="self-start font-medium underline underline-offset-4"
                      >
                        {t("read")}
                        <span className="sr-only">
                          {" : "}
                          {excerpt(subtext.body, 60)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))
          )}
        </>
      )}
    </section>
  );
}
