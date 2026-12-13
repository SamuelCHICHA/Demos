import Link from "next/link";
import { useTranslations } from "next-intl";

import type { ModerationTarget } from "@/lib/moderation";

/** A small "Signaler" link to the report page for one piece of content. */
export function ReportLink({
  kind,
  id,
}: {
  kind: ModerationTarget;
  id: number;
}) {
  const t = useTranslations("Moderation");
  return (
    <Link
      href={`/report?kind=${kind}&id=${id}`}
      rel="nofollow"
      className="text-muted inline-flex min-h-11 items-center text-sm underline underline-offset-4"
    >
      {t("report")}
      <span className="sr-only"> {t(`what.${kind}`)}</span>
    </Link>
  );
}
