import Link from "next/link";
import { io } from "next/cache";
import { getTranslations } from "next-intl/server";

import { listDebates, scheduleBlock } from "@/db/debates";
import { getSession } from "@/lib/session";

/**
 * A proposal's live debates, and a link to schedule one for those who can.
 * Never cached: put it inside Suspense.
 */
export async function DebateSection({ proposalId }: { proposalId: number }) {
  const session = await getSession();
  await io();
  const now = new Date();
  const [debates, allowed, t] = await Promise.all([
    listDebates(proposalId, now),
    session
      ? scheduleBlock(session.user.id, proposalId, now)
      : Promise.resolve(null),
    getTranslations("Debates"),
  ]);
  const shown = debates.filter((debate) => debate.state !== "cancelled");
  const canSchedule = allowed?.ok === true;
  if (shown.length === 0 && !canSchedule) return null;

  return (
    <section aria-labelledby="titre-debats" className="flex flex-col gap-4">
      <h2 id="titre-debats" className="text-xl font-semibold">
        {t("title")}
      </h2>
      <p className="text-muted text-pretty">{t("intro")}</p>
      {shown.length === 0 ? (
        <p>{t("none")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((debate) => (
            <li
              key={debate.id}
              className="flex flex-col gap-1 rounded-md border border-current/30 p-4"
            >
              <p className="text-sm font-medium">
                <span
                  className={
                    debate.state === "live"
                      ? "bg-foreground text-background rounded-sm px-2 py-0.5"
                      : "text-muted"
                  }
                >
                  {t(`states.${debate.state}`)}
                </span>
              </p>
              <Link
                href={`/proposals/${proposalId}/debates/${debate.id}`}
                className="font-semibold text-pretty underline underline-offset-4"
              >
                {debate.topic}
              </Link>
              <p className="text-muted text-sm">
                <time dateTime={debate.startsAt.toISOString()}>
                  {t("when", { start: debate.startsAt, end: debate.endsAt })}
                </time>
              </p>
            </li>
          ))}
        </ul>
      )}
      {canSchedule && (
        <Link
          href={`/proposals/${proposalId}/debates/new`}
          className="self-start font-medium underline underline-offset-4"
        >
          {t("schedule")}
        </Link>
      )}
    </section>
  );
}
