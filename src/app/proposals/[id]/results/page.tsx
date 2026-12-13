import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { MIN_SUB_AREA_VOTERS, voterCount } from "@/lib/results";
import { VOTE_CHOICES, type Tally } from "@/lib/votes";

import { getCachedProposal, getCachedResults } from "../../cached";
import { VerifyForm } from "./verify-form";

type Params = Promise<{ id: string }>;

async function load(params: Params) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return null;
  return getCachedProposal(Number(id));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const [proposal, t] = await Promise.all([
    load(params),
    getTranslations("Results"),
  ]);
  if (!proposal) return {};
  return {
    title: t("metaTitle", { title: proposal.title }),
    alternates: { canonical: `/proposals/${proposal.id}/results` },
  };
}

/** A table with its own scroll area, so it never overflows the page. */
function TableRegion({
  id,
  caption,
  children,
}: {
  id: string;
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="region"
      aria-labelledby={id}
      tabIndex={0}
      className="max-w-full overflow-x-auto rounded-md"
    >
      <table className="w-full border-collapse text-left tabular-nums [&_td]:border-t [&_td]:border-current/20 [&_td]:py-2 [&_td]:pe-4 [&_th]:py-2 [&_th]:pe-4">
        <caption id={id} className="sr-only">
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

async function Results({ params }: { params: Params }) {
  const proposal = await load(params);
  if (!proposal || proposal.removedAt) notFound();
  const [results, t, tVotes, format] = await Promise.all([
    getCachedResults(proposal.id),
    getTranslations("Results"),
    getTranslations("Votes"),
    getFormatter(),
  ]);
  const percent = (part: number, whole: number) =>
    format.number(whole ? part / whole : 0, {
      style: "percent",
      maximumFractionDigits: 1,
    });

  const header = (
    <>
      <h1
        id="titre-resultats"
        className="text-3xl font-semibold tracking-tight text-balance"
      >
        {t("title")} : {proposal.title}
      </h1>
      <Link
        href={`/proposals/${proposal.id}`}
        className="self-start font-medium underline underline-offset-4"
      >
        {t("back")}
      </Link>
    </>
  );

  if (!results) {
    const message =
      proposal.status === "closed"
        ? t("notVoted")
        : proposal.status === "result"
          ? t("freezing")
          : t("notOver", { date: proposal.endsAt ?? new Date() });
    return (
      <>
        {header}
        <p className="text-pretty">{message}</p>
      </>
    );
  }

  const { final } = results;
  const voters = voterCount(final.tally);
  const adopted = results.subtexts.filter((s) => s.outcome === "adopted");
  const notKept = results.subtexts.filter((s) => s.outcome !== "adopted");
  const counts = (tally: Tally) =>
    VOTE_CHOICES.map((choice) => <td key={choice}>{tally[choice]}</td>);

  return (
    <>
      {header}
      <p className="text-muted text-sm text-pretty">
        {t("frozenAt", { date: final.frozenAt })}
      </p>

      <section
        aria-labelledby="titre-vote-final"
        className="flex flex-col gap-3 rounded-md border-2 border-current/60 p-4"
      >
        <h2 id="titre-vote-final" className="text-xl font-semibold">
          {t("finalTitle")}
        </h2>
        <p className="text-2xl font-semibold">
          {t(
            `outcomes.${final.outcome === "adopted" ? "adopted" : "rejected"}`,
          )}
        </p>
        <TableRegion id="legende-voix" caption={t("tableCaption")}>
          <thead>
            <tr>
              <th scope="col">{t("choice")}</th>
              <th scope="col">{t("votes")}</th>
              <th scope="col">{t("share")}</th>
            </tr>
          </thead>
          <tbody>
            {VOTE_CHOICES.map((choice) => (
              <tr key={choice}>
                <th
                  scope="row"
                  className="border-t border-current/20 font-normal"
                >
                  {tVotes(`choices.${choice}`)}
                </th>
                <td>{final.tally[choice]}</td>
                <td>{percent(final.tally[choice], voters)}</td>
              </tr>
            ))}
          </tbody>
        </TableRegion>
        <p>
          {final.eligible > 0
            ? t("turnout", {
                voters,
                eligible: final.eligible,
                rate: voters / final.eligible,
              })
            : t("turnoutNone", { voters })}
        </p>
        <p className="text-muted text-sm text-pretty">{t("advisory")}</p>
      </section>

      <section
        aria-labelledby="titre-amendements"
        className="flex flex-col gap-3"
      >
        <h2 id="titre-amendements" className="text-xl font-semibold">
          {t("subtextsTitle")}
        </h2>
        {results.subtexts.length === 0 ? (
          <p>{t("subtextsNone")}</p>
        ) : (
          <>
            {adopted.length === 0 ? (
              <p>{t("adoptedNone")}</p>
            ) : (
              <>
                <p>{t("adoptedIntro", { count: adopted.length })}</p>
                <ul className="flex flex-col gap-3">
                  {adopted.map((subtext) => (
                    <li
                      key={subtext.id}
                      className="flex flex-col gap-1 border-s-4 border-current/40 ps-3"
                    >
                      <p className="text-pretty whitespace-pre-line">
                        {subtext.body}
                      </p>
                      <p className="text-muted text-sm">
                        {tVotes("outcomeDetail", {
                          outcome: tVotes(`outcomes.${subtext.outcome}`),
                          ...subtext.tally,
                        })}
                      </p>
                      <Link
                        href={`/proposals/${proposal.id}/subtexts/${subtext.id}`}
                        className="self-start text-sm underline underline-offset-4"
                      >
                        {t("subtextLink")}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {notKept.length > 0 && (
              <details className="flex flex-col gap-2">
                <summary className="cursor-pointer py-2 font-medium">
                  {t("notKept", { count: notKept.length })}
                </summary>
                <ul className="flex flex-col gap-3 pt-2">
                  {notKept.map((subtext) => (
                    <li key={subtext.id} className="flex flex-col gap-1">
                      <p className="text-pretty whitespace-pre-line">
                        {subtext.body}
                      </p>
                      <p className="text-muted text-sm">
                        {tVotes("outcomeDetail", {
                          outcome: tVotes(`outcomes.${subtext.outcome}`),
                          ...subtext.tally,
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>

      <section
        aria-labelledby="titre-territoires"
        className="flex flex-col gap-3"
      >
        <h2 id="titre-territoires" className="text-xl font-semibold">
          {t("areasTitle")}
        </h2>
        {final.breakdown ? (
          <>
            <TableRegion id="legende-territoires" caption={t("areasCaption")}>
              <thead>
                <tr>
                  <th scope="col">{t("area")}</th>
                  {VOTE_CHOICES.map((choice) => (
                    <th key={choice} scope="col">
                      {tVotes(`choices.${choice}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {final.breakdown.areas.map((area) => (
                  <tr key={area.areaId}>
                    <th
                      scope="row"
                      className="border-t border-current/20 font-normal"
                    >
                      {area.name}
                    </th>
                    {counts(area.tally)}
                  </tr>
                ))}
                {final.breakdown.others && (
                  <tr>
                    <th
                      scope="row"
                      className="border-t border-current/20 font-normal"
                    >
                      {t("others")}
                    </th>
                    {counts(final.breakdown.others)}
                  </tr>
                )}
              </tbody>
            </TableRegion>
            <p className="text-muted text-sm text-pretty">
              {t("areasExplain", { min: MIN_SUB_AREA_VOTERS })}
            </p>
          </>
        ) : (
          <p className="text-pretty">{t("areasNone")}</p>
        )}
      </section>

      <section aria-labelledby="titre-verifier" className="flex flex-col gap-3">
        <h2 id="titre-verifier" className="text-xl font-semibold">
          {t("verifyTitle")}
        </h2>
        <p className="text-pretty">{t("verifyIntro")}</p>
        <VerifyForm proposalId={proposal.id} />
      </section>

      <section
        aria-labelledby="titre-empreinte"
        className="flex flex-col gap-3"
      >
        <h2 id="titre-empreinte" className="text-xl font-semibold">
          {t("proofTitle")}
        </h2>
        <p className="text-pretty">{t("proofExplain")}</p>
        <p className="flex flex-col gap-1">
          <span className="text-muted text-sm">{t("proofLabel")}</span>
          <code className="font-mono text-sm break-all">{final.setHash}</code>
        </p>
        <ul className="flex flex-col gap-2">
          <li>
            <a
              href={`/proposals/${proposal.id}/results/export?format=csv`}
              download
              className="font-medium underline underline-offset-4"
            >
              {t("downloadCsv")}
            </a>
          </li>
          <li>
            <a
              href={`/proposals/${proposal.id}/results/export?format=json`}
              download
              className="font-medium underline underline-offset-4"
            >
              {t("downloadJson")}
            </a>
          </li>
        </ul>
      </section>
    </>
  );
}

export default async function ResultsPage({
  params,
}: PageProps<"/proposals/[id]/results">) {
  const t = await getTranslations("ProposalPage");
  return (
    <article
      aria-labelledby="titre-resultats"
      className="flex max-w-2xl flex-col gap-8"
    >
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Results params={params} />
      </Suspense>
    </article>
  );
}
