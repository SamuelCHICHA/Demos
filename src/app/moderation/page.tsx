import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { db } from "@/db/index";
import { isModerator, listQueue } from "@/db/moderation";
import { appealsToJudge, removalVotesFor } from "@/db/moderators";
import { rulebookRules } from "@/db/schema";
import { SOURCE_RULE } from "@/lib/moderation";
import { getSession } from "@/lib/session";

import { DecisionForm } from "./decision-form";
import { JudgeForm, RemovalBallotForm, StatementForm } from "./forms";
import { RemovalVoteEntry } from "./removal-vote-entry";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Moderation");
  return { title: t("queueTitle"), robots: { index: false } };
}

async function Queue() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const t = await getTranslations("Moderation");
  if (!(await isModerator(session.user.id))) {
    return <p>{t("notModerator")}</p>;
  }
  const [items, allRules] = await Promise.all([
    listQueue(session.user.id),
    db
      .select({ number: rulebookRules.number, title: rulebookRules.title })
      .from(rulebookRules)
      .orderBy(rulebookRules.number),
  ]);
  const rules = allRules.filter((rule) => rule.number !== SOURCE_RULE);
  const titleOf = (number: number) =>
    allRules.find((rule) => rule.number === number)?.title ?? "";

  const [appeals, votes] = await Promise.all([
    appealsToJudge(session.user.id),
    removalVotesFor(session.user.id),
  ]);
  return (
    <>
      {appeals.length > 0 && (
        <section
          aria-labelledby="titre-contestations"
          className="flex flex-col gap-4"
        >
          <h2 id="titre-contestations" className="text-2xl font-semibold">
            {t("judgeTitle")}
          </h2>
          <p className="text-pretty">{t("judgeIntro")}</p>
          <ol className="flex flex-col gap-6">
            {appeals.map((appeal) => (
              <li key={appeal.appealId}>
                <article
                  aria-labelledby={`contestation-${appeal.appealId}`}
                  className="flex flex-col gap-3 rounded-md border border-current/30 p-4"
                >
                  <h3
                    id={`contestation-${appeal.appealId}`}
                    className="text-lg font-semibold text-pretty"
                  >
                    {t("judgeDecision", {
                      decision: t(`logDecision.${appeal.decision}`),
                      number: appeal.ruleNumber,
                      title: appeal.ruleTitle,
                    })}
                  </h3>
                  {appeal.content ? (
                    <>
                      <p className="text-muted text-sm">
                        {t("queueOn", {
                          kind: t(`kinds.${appeal.content.kind}`),
                          proposal: appeal.content.proposalTitle,
                        })}
                      </p>
                      <blockquote className="border-l-4 border-current/40 pl-4 text-pretty whitespace-pre-line">
                        {appeal.content.text}
                      </blockquote>
                    </>
                  ) : (
                    <p>{t("judgeContentGone")}</p>
                  )}
                  <p className="text-muted text-sm">
                    {t("judgeModeratorReason")}
                  </p>
                  <p className="text-pretty whitespace-pre-line">
                    {appeal.moderatorReason}
                  </p>
                  <p className="text-muted text-sm">{t("judgeAppealReason")}</p>
                  <p className="text-pretty whitespace-pre-line">
                    {appeal.reason}
                  </p>
                  <JudgeForm appealId={appeal.appealId} />
                </article>
              </li>
            ))}
          </ol>
        </section>
      )}
      {votes.length > 0 && (
        <section
          aria-labelledby="titre-revocations"
          className="flex flex-col gap-4"
        >
          <h2 id="titre-revocations" className="text-2xl font-semibold">
            {t("removalTitle")}
          </h2>
          <p className="text-pretty">{t("removalIntro")}</p>
          <ol className="flex flex-col gap-6">
            {votes.map((vote) => (
              <li key={vote.id} className="flex flex-col gap-3">
                <RemovalVoteEntry vote={vote} linkDecision />
                {vote.concerned ? (
                  <>
                    <p className="text-pretty">{t("concernedIntro")}</p>
                    <StatementForm voteId={vote.id} />
                  </>
                ) : (
                  <>
                    {vote.myBallot !== null && (
                      <p>
                        {t("ballotMine", {
                          choice: t(
                            `ballotChoices.${vote.myBallot ? "yes" : "no"}`,
                          ),
                        })}
                      </p>
                    )}
                    <RemovalBallotForm
                      voteId={vote.id}
                      moderatorNumber={vote.moderatorNumber}
                    />
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      <section
        aria-labelledby="titre-signalements"
        className="flex flex-col gap-4"
      >
        <h2 id="titre-signalements" className="text-2xl font-semibold">
          {t("reportsTitle")}
        </h2>
        {items.length === 0 ? (
          <p>{t("queueEmpty")}</p>
        ) : (
          <ol className="flex flex-col gap-6">
            {items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <article
                  aria-labelledby={`signalement-${item.kind}-${item.id}`}
                  className="flex flex-col gap-3 rounded-md border border-current/30 p-4"
                >
                  <h3
                    id={`signalement-${item.kind}-${item.id}`}
                    className="text-lg font-semibold text-pretty"
                  >
                    {t("queueOn", {
                      kind: t(`kinds.${item.kind}`),
                      proposal: item.proposalTitle,
                    })}
                  </h3>
                  <p className="text-muted text-sm">
                    {t("queueReported", { date: item.firstReportedAt })} ·{" "}
                    <Link
                      href={item.href}
                      className="underline underline-offset-4"
                    >
                      {t("reportContext")}
                    </Link>
                  </p>
                  <blockquote className="border-l-4 border-current/40 pl-4 text-pretty whitespace-pre-line">
                    {item.text}
                  </blockquote>
                  <div>
                    <h4 className="font-medium">{t("queueRules")}</h4>
                    <ul className="list-disc ps-6">
                      {item.rules.map((rule) => (
                        <li key={rule.number}>
                          {t("queueRuleCount", {
                            number: rule.number,
                            title: titleOf(rule.number),
                            count: rule.count,
                          })}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {item.details.length > 0 && (
                    <div>
                      <h4 className="font-medium">{t("queueDetails")}</h4>
                      <ul className="list-disc ps-6">
                        {item.details.map((detail, index) => (
                          <li key={index} className="text-pretty">
                            {detail}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <DecisionForm
                    target={{ kind: item.kind, id: item.id }}
                    rules={rules}
                    suggestedRule={item.rules[0]?.number ?? 1}
                  />
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

export default async function ModerationPage() {
  const t = await getTranslations("Moderation");
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        {t("queueHeading")}
      </h1>
      <p className="text-pretty">{t("queueIntro")}</p>
      <Link
        href="/moderation/log"
        className="self-start underline underline-offset-4"
      >
        {t("logTitle")}
      </Link>
      <Suspense>
        <Queue />
      </Suspense>
    </div>
  );
}
