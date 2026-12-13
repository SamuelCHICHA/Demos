import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getSubtext } from "@/db/subtexts";
import { RemovedNotice } from "@/app/moderation/removed-notice";
import { ReportLink } from "@/app/report/report-link";

import { ArgumentSection } from "../../../arguments/argument-section";
import { CommentSection } from "../../../comments/comment-section";
import { VoteSection } from "../../../votes/vote-section";
import { Cosigning, CosigningSkeleton } from "../../../cosigning";

type Params = Promise<{ id: string; subtextId: string }>;
type SearchParams = Promise<{ created?: string | string[] }>;

async function load(params: Params) {
  const { id, subtextId } = await params;
  if (!/^\d{1,9}$/.test(id) || !/^\d{1,9}$/.test(subtextId)) return null;
  return getSubtext(Number(id), Number(subtextId));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const [subtext, t] = await Promise.all([
    load(params),
    getTranslations("SubtextPage"),
  ]);
  if (!subtext) return {};
  return {
    title: `${t("title")} · ${subtext.proposalTitle}`,
    description: subtext.purpose,
  };
}

async function Created({ searchParams }: { searchParams: SearchParams }) {
  const { created } = await searchParams;
  if (created !== "1") return null;
  const t = await getTranslations("SubtextPage");
  return (
    <p role="status" className="font-medium">
      {t("created")}
    </p>
  );
}

async function SubtextView({ params }: { params: Params }) {
  const subtext = await load(params);
  if (!subtext) notFound();
  const [t, tPage, format] = await Promise.all([
    getTranslations("SubtextPage"),
    getTranslations("ProposalPage"),
    getFormatter(),
  ]);
  if (subtext.removedAt) {
    return (
      <RemovedNotice
        kind="subtext"
        id={subtext.id}
        backHref={`/proposals/${subtext.proposalId}`}
      />
    );
  }

  return (
    <article aria-labelledby="titre-amendement" className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1
          id="titre-amendement"
          className="text-3xl font-semibold tracking-tight text-balance"
        >
          {t("title")}
        </h1>
        <p className="text-lg text-pretty">
          {t("point", { title: subtext.pointTitle })}
        </p>
      </header>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">{t("proposal")}</dt>
        <dd>
          <Link
            href={`/proposals/${subtext.proposalId}`}
            className="underline underline-offset-4"
          >
            {subtext.proposalTitle}
          </Link>
        </dd>
        <dt className="text-muted">{t("author")}</dt>
        <dd>{subtext.authorName || tPage("anonymousAuthor")}</dd>
        <dt className="text-muted">{t("createdAt")}</dt>
        <dd>
          <time dateTime={subtext.createdAt.toISOString()}>
            {format.dateTime(subtext.createdAt, { dateStyle: "long" })}
          </time>
        </dd>
      </dl>

      <blockquote className="border-l-4 border-current/40 pl-4 text-lg text-pretty whitespace-pre-line">
        {subtext.body}
      </blockquote>
      <ReportLink kind="subtext" id={subtext.id} />

      <Suspense fallback={<CosigningSkeleton />}>
        <Cosigning
          target={{ kind: "subtext", id: subtext.id }}
          messages="SubtextPage.cosign"
        />
      </Suspense>

      <Suspense>
        <VoteSection target={{ kind: "subtext", id: subtext.id }} />
      </Suspense>

      <section aria-labelledby="titre-pourquoi" className="flex flex-col gap-2">
        <h2 id="titre-pourquoi" className="text-xl font-semibold">
          {t("purpose")}
        </h2>
        <p className="text-pretty whitespace-pre-line">{subtext.purpose}</p>
      </section>

      <p className="text-muted text-sm">{t("licence")}</p>

      <Suspense>
        <ArgumentSection
          target={{ proposalId: subtext.proposalId, subtextId: subtext.id }}
          title="subtextTitle"
        />
      </Suspense>
      <Suspense>
        <CommentSection
          target={{ proposalId: subtext.proposalId, subtextId: subtext.id }}
          title="subtextTitle"
        />
      </Suspense>
    </article>
  );
}

export default function SubtextPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Suspense>
        <Created searchParams={searchParams} />
      </Suspense>
      <Suspense>
        <SubtextView params={params} />
      </Suspense>
    </div>
  );
}
