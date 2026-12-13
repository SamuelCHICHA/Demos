import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { db } from "@/db/index";
import { getTarget } from "@/db/moderation";
import { rulebookRules } from "@/db/schema";
import { isReportableRule, parseTarget } from "@/lib/moderation";
import { getSession } from "@/lib/session";

import { ReportForm } from "./report-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Moderation");
  return { title: t("reportTitle"), robots: { index: false } };
}

/** The longest excerpt of the content shown on the page. */
const EXCERPT = 400;

async function Report({
  searchParams,
}: {
  searchParams: PageProps<"/report">["searchParams"];
}) {
  const { kind, id } = await searchParams;
  const target = parseTarget(kind, id);
  const [t, session] = await Promise.all([
    getTranslations("Moderation"),
    getSession(),
  ]);
  const content = target ? await getTarget(target) : null;
  if (!target || !content || content.removed) {
    return <p>{t("reportNotFound")}</p>;
  }
  const excerpt =
    content.text.length > EXCERPT
      ? `${content.text.slice(0, EXCERPT)}…`
      : content.text;

  const blocked = !session
    ? {
        text: t("reportBlocked.signedOut"),
        href: "/sign-in",
        link: t("reportBlocked.signedOutLink"),
      }
    : !session.user.phoneNumberVerified
      ? {
          text: t("reportBlocked.phone"),
          href: "/account/phone",
          link: t("reportBlocked.phoneLink"),
        }
      : null;
  const rules = (
    await db
      .select({ number: rulebookRules.number, title: rulebookRules.title })
      .from(rulebookRules)
      .orderBy(rulebookRules.number)
  ).filter((rule, _, all) =>
    isReportableRule(
      rule.number,
      all.map((r) => r.number),
    ),
  );

  return (
    <>
      <section aria-labelledby="titre-contenu" className="flex flex-col gap-2">
        <h2 id="titre-contenu" className="text-xl font-semibold">
          {t("reportContent")} : {t(`kinds.${content.kind}`)}
        </h2>
        <blockquote className="border-l-4 border-current/40 pl-4 text-pretty whitespace-pre-line">
          {excerpt}
        </blockquote>
        <Link
          href={content.href}
          className="self-start underline underline-offset-4"
        >
          {t("reportContext")}
        </Link>
      </section>
      {blocked ? (
        <p className="text-pretty">
          {blocked.text}{" "}
          <Link
            href={blocked.href}
            className="font-medium underline underline-offset-4"
          >
            {blocked.link}
          </Link>
        </p>
      ) : (
        <ReportForm target={target} rules={rules} backHref={content.href} />
      )}
    </>
  );
}

export default async function ReportPage({
  searchParams,
}: PageProps<"/report">) {
  const t = await getTranslations("Moderation");
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        {t("reportTitle")}
      </h1>
      <p className="text-pretty">{t("reportIntro")}</p>
      <Suspense>
        <Report searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
