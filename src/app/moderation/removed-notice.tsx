import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { removalsOf } from "@/db/moderation";

/** Shown in place of a proposal or subtext a moderator removed. */
export async function RemovedNotice({
  kind,
  id,
  backHref,
}: {
  kind: "proposal" | "subtext";
  id: number;
  backHref?: string;
}) {
  const [t, removals] = await Promise.all([
    getTranslations("Moderation"),
    removalsOf(kind, [id]),
  ]);
  const number = removals.get(id) ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">
        {kind === "proposal" ? t("removedProposalTitle") : t("kinds.subtext")}
      </h1>
      <p className="text-pretty">
        {kind === "proposal"
          ? t("removedProposal", { number })
          : t("removedSubtext", { number })}
      </p>
      <Link
        href="/moderation/log"
        className="self-start font-medium underline underline-offset-4"
      >
        {t("removedLogLink")}
      </Link>
      {backHref && (
        <Link
          href={backHref}
          className="self-start underline underline-offset-4"
        >
          {t("backToContent")}
        </Link>
      )}
    </div>
  );
}
