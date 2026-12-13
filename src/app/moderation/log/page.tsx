import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { LOG_PAGE_SIZE, isModerator, listLog } from "@/db/moderation";
import { getSession } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Moderation");
  return { title: t("logTitle"), description: t("logIntro") };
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
      <Suspense>
        <Log searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
