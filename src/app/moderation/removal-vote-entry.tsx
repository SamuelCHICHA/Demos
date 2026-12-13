import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import type { RemovalVoteView } from "@/db/moderators";

/** One removal vote, as the public sees it. */
export async function RemovalVoteEntry({
  vote,
  linkDecision = false,
}: {
  vote: RemovalVoteView;
  linkDecision?: boolean;
}) {
  const [t, format] = await Promise.all([
    getTranslations("Moderation"),
    getFormatter(),
  ]);
  return (
    <article
      aria-labelledby={`vote-revocation-${vote.id}`}
      className="flex flex-col gap-2 rounded-md border border-current/30 p-4"
    >
      <h3 id={`vote-revocation-${vote.id}`} className="font-semibold">
        {t("removalEntry", { number: vote.moderatorNumber })}
      </h3>
      <p className="text-muted text-sm">
        <time dateTime={vote.createdAt.toISOString()}>
          {format.dateTime(vote.createdAt, { dateStyle: "long" })}
        </time>
      </p>
      <p className="font-medium">
        {vote.outcome
          ? t(`removalResult.${vote.outcome}`, {
              yes: vote.yesCount ?? 0,
              no: vote.noCount ?? 0,
            })
          : t("removalOpen", { date: vote.closesAt })}
      </p>
      <p className="text-muted text-sm">{t("removalReason")}</p>
      <p className="text-pretty whitespace-pre-line">{vote.reason}</p>
      <p className="text-muted text-sm">{t("removalStatement")}</p>
      <p className="text-pretty whitespace-pre-line">
        {vote.statement || t("removalNoStatement")}
      </p>
      {linkDecision && (
        <Link
          href={`/moderation/decisions/${vote.actionId}`}
          className="self-start text-sm underline underline-offset-4"
        >
          {t("removalDecisionLink")}
        </Link>
      )}
    </article>
  );
}
