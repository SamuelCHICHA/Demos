import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { LOG_PAGE_SIZE, isModerator, listLog } from "@/db/moderation";
import { appealOutcomes, listRemovalVotes } from "@/db/moderators";
import { getSession } from "@/lib/session";

import { RemovalVoteEntry } from "../removal-vote-entry";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Moderation");
  return { title: t("logTitle"), description: t("logIntro") };
}

async function RemovalVotes() {
  const [votes, t] = await Promise.all([
    listRemovalVotes(),
    getTranslations("Moderation"),
  ]);
  return (
    <section
      aria-labelledby="titre-revocations"
      className="flex flex-col gap-4"
    >
      <h2 id="titre-revocations" className="text-2xl font-semibold">
        {t("removalTitle")}
      </h2>
      <p className="text-pretty">{t("removalIntro")}</p>
      {votes.length === 0 ? (
        <p>{t("removalNone")}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {votes.map((vote) => (
            <li key={vote.id}>
              <RemovalVoteEntry vote={vote} linkDecision />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

async function QueueLink() {
  const session = await getSession();
  if (!session || !(await isModerator(session.user.id))) return null;
  const t = await getTranslations("Moderation");
  return (
    <Link
      href="/moderation"
      className="self-start underline underline-offset-4"
    >
      {t("logQueueLink")}
    </Link>
  );
}

async function Log({
  searchParams,
}: {
  searchParams: PageProps<"/moderation/log">["searchParams"];
}) {
  const { before } = await searchParams;
  const cursor =
    typeof before === "string" && /^\d{1,9}$/.test(before)
      ? Number(before)
      : undefined;
  const [entries, t, format] = await Promise.all([
    listLog(cursor),
    getTranslations("Moderation"),
    getFormatter(),
  ]);
  if (entries.length === 0) return <p>{t("logEmpty")}</p>;
  const appeals = await appealOutcomes(entries.map((entry) => entry.id));
  const last = entries.at(-1)!;
  return (
    <>
      <ol className="flex flex-col gap-4">
        {entries.map((entry) => (
          <li
            key={entry.id}
            id={`decision-${entry.id}`}
            className="flex flex-col gap-1 rounded-md border border-current/30 p-4"
          >
            <p className="text-muted text-sm">
              <time dateTime={entry.createdAt.toISOString()}>
                {format.dateTime(entry.createdAt, {
                  dateStyle: "long",
                  timeStyle: "short",
                })}
              </time>{" "}
              · {t("logModerator", { number: entry.moderatorNumber })}
            </p>
            <p className="font-semibold text-pretty">
              {t(`logDecision.${entry.decision}`)} :{" "}
              {t("logEntryTitle", { kind: t(`kinds.${entry.kind}`) })}
              <Link
                href={`/proposals/${entry.proposalId}`}
                className="underline underline-offset-4"
              >
                {entry.proposalTitle}
              </Link>
            </p>
            <p>
              {t("logRule", {
                number: entry.ruleNumber,
                title: entry.ruleTitle,
              })}
            </p>
            <p className="text-pretty whitespace-pre-line">{entry.reason}</p>
            {appeals.has(entry.id) && (
              <p className="self-start rounded-sm border border-current px-2 py-0.5 text-sm font-medium">
                {t(`appealStatus.${appeals.get(entry.id)!}`)}
              </p>
            )}
            <Link
              href={`/moderation/decisions/${entry.id}`}
              className="inline-flex min-h-11 items-center self-start text-sm underline underline-offset-4"
            >
              {t("decisionDetails")}
              <span className="sr-only">
                {" "}
                {t("decisionTitle", { id: entry.id })}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {entries.length === LOG_PAGE_SIZE && (
        <Link
          href={`/moderation/log?before=${last.id}`}
          className="self-start font-medium underline underline-offset-4"
        >
          {t("logOlder")}
        </Link>
      )}
    </>
  );
}

export default async function ModerationLogPage({
  searchParams,
}: PageProps<"/moderation/log">) {
  const t = await getTranslations("Moderation");
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("logTitle")}</h1>
      <p className="text-pretty">{t("logIntro")}</p>
      <Suspense>
        <QueueLink />
      </Suspense>
      <Link
        href="/moderation/apply"
        className="self-start underline underline-offset-4"
      >
        {t("applyLink")}
      </Link>
      <section
        aria-labelledby="titre-decisions"
        className="flex flex-col gap-4"
      >
        <h2 id="titre-decisions" className="text-2xl font-semibold">
          {t("logDecisions")}
        </h2>
        <Suspense>
          <Log searchParams={searchParams} />
        </Suspense>
      </section>
      <Suspense>
        <RemovalVotes />
      </Suspense>
    </div>
  );
}
