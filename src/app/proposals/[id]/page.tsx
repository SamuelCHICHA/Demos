import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";

import { finalVoteOpensAt } from "@/lib/lifecycle";
import { getDraftPreview } from "@/db/proposals";
import { getSession } from "@/lib/session";
import { RemovedNotice } from "@/app/moderation/removed-notice";
import { ReportLink } from "@/app/report/report-link";

import { getCachedProposal } from "../cached";
import { ArgumentSection } from "../arguments/argument-section";
import { CommentSection } from "../comments/comment-section";
import { DebateSection } from "../debates/debate-section";
import { VoteSection } from "../votes/vote-section";
import { Cosigning, CosigningSkeleton } from "../cosigning";
import { SubtextList } from "./subtexts/list";
import { PublishForm } from "./publish-form";

type Params = Promise<{ id: string }>;

function parseId(id: string) {
  return /^\d{1,9}$/.test(id) ? Number(id) : null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const id = parseId((await params).id);
  const proposal = id === null ? null : await getCachedProposal(id);
  if (proposal?.removedAt) {
    const tModeration = await getTranslations("Moderation");
    return {
      title: tModeration("removedProposalTitle"),
      robots: { index: false },
    };
  }
  if (!proposal) {
    // A draft preview, or nothing: keep it out of search engines.
    const t = await getTranslations("ProposalPage");
    return { title: t("previewTitle"), robots: { index: false } };
  }
  return {
    title: proposal.title,
    description: proposal.purpose,
    alternates: { canonical: `/proposals/${proposal.id}` },
    openGraph: {
      type: "article",
      locale: "fr_FR",
      siteName: "Demos",
      url: `/proposals/${proposal.id}`,
      title: proposal.title,
      description: proposal.purpose,
      publishedTime: proposal.publishedAt?.toISOString(),
    },
    twitter: { card: "summary" },
  };
}

type Proposal = NonNullable<Awaited<ReturnType<typeof getCachedProposal>>>;

/** The proposal itself, the same for a draft preview and once published. */
async function ProposalView({
  proposal,
  cosigning,
  subtexts,
}: {
  proposal: Proposal;
  /** Co-signing, shown after the summary once published. */
  cosigning?: ReactNode;
  /** The subtexts, after the text once published. */
  subtexts?: ReactNode;
}) {
  const [t, tForm, format] = await Promise.all([
    getTranslations("ProposalPage"),
    getTranslations("DraftForm"),
    getFormatter(),
  ]);
  const date = (value: Date) => format.dateTime(value, { dateStyle: "long" });
  const area =
    proposal.areaLevel === "world"
      ? proposal.areaName
      : tForm("area.option", {
          name: proposal.areaName,
          level: tForm(`levels.${proposal.areaLevel}`),
        });

  return (
    <article
      aria-labelledby="titre-proposition"
      className="flex flex-col gap-8"
    >
      <h1
        id="titre-proposition"
        className="text-3xl font-semibold tracking-tight text-balance"
      >
        {proposal.title}
      </h1>

      <section aria-labelledby="titre-en-bref">
        <h2 id="titre-en-bref" className="sr-only">
          {t("details")}
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">{t("level")}</dt>
          <dd>{area}</dd>
          <dt className="text-muted">{t("category")}</dt>
          <dd>{tForm(`categories.${proposal.category}`)}</dd>
          <dt className="text-muted">{t("stage")}</dt>
          <dd>{t(`stages.${proposal.status}`)}</dd>
          <dt className="text-muted">{t("author")}</dt>
          <dd>{proposal.authorName || t("anonymousAuthor")}</dd>
          {proposal.publishedAt && proposal.endsAt ? (
            <>
              <dt className="text-muted">{t("publishedAt")}</dt>
              <dd>
                <time dateTime={proposal.publishedAt.toISOString()}>
                  {date(proposal.publishedAt)}
                </time>
              </dd>
              <dt className="text-muted">{t("finalVote")}</dt>
              <dd>
                <time
                  dateTime={finalVoteOpensAt(proposal.endsAt).toISOString()}
                >
                  {date(finalVoteOpensAt(proposal.endsAt))}
                </time>
              </dd>
              <dt className="text-muted">{t("endsAt")}</dt>
              <dd>
                <time dateTime={proposal.endsAt.toISOString()}>
                  {date(proposal.endsAt)}
                </time>
              </dd>
            </>
          ) : (
            <>
              <dt className="text-muted">{t("duration")}</dt>
              <dd>{t("durationDays", { days: proposal.durationDays })}</dd>
            </>
          )}
        </dl>
      </section>

      {cosigning && <ReportLink kind="proposal" id={proposal.id} />}
      {cosigning}

      <section aria-labelledby="titre-objectif" className="flex flex-col gap-2">
        <h2 id="titre-objectif" className="text-xl font-semibold">
          {t("purpose")}
        </h2>
        <p className="text-lg text-pretty whitespace-pre-line">
          {proposal.purpose}
        </p>
      </section>

      <section aria-labelledby="titre-texte" className="flex flex-col gap-4">
        <h2 id="titre-texte" className="text-xl font-semibold">
          {t("body")}
        </h2>
        {proposal.body.split("\n\n").map((paragraph, index) => (
          <p key={index} className="text-pretty whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </section>

      <p className="text-muted text-sm">{t("licence")}</p>

      {subtexts}
    </article>
  );
}

async function ProposalOrPreview({ params }: { params: Params }) {
  const id = parseId((await params).id);
  if (id === null) notFound();

  const proposal = await getCachedProposal(id);
  if (proposal?.removedAt) {
    return <RemovedNotice kind="proposal" id={proposal.id} />;
  }
  if (proposal) {
    return (
      <ProposalView
        proposal={proposal}
        cosigning={
          <>
            <Suspense fallback={<CosigningSkeleton />}>
              <Cosigning
                target={{ kind: "proposal", id: proposal.id }}
                messages="ProposalPage.cosign"
              />
            </Suspense>
            <Suspense>
              <VoteSection target={{ kind: "proposal", id: proposal.id }} />
            </Suspense>
          </>
        }
        subtexts={
          <>
            <Suspense>
              <SubtextList proposalId={proposal.id} />
            </Suspense>
            <Suspense>
              <DebateSection proposalId={proposal.id} />
            </Suspense>
            <Suspense>
              <ArgumentSection
                target={{ proposalId: proposal.id }}
                title="title"
              />
            </Suspense>
            <Suspense>
              <CommentSection
                target={{ proposalId: proposal.id }}
                title="title"
              />
            </Suspense>
          </>
        }
      />
    );
  }

  // Not published: only its author can see it, as a preview.
  const session = await getSession();
  const draft = session ? await getDraftPreview(session.user.id, id) : null;
  if (!draft) notFound();

  const t = await getTranslations("ProposalPage");
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3 rounded-md border border-current/30 p-4">
        <p>{t("draftNotice")}</p>
        <Link
          href={`/proposals/drafts/${draft.id}`}
          className="self-start font-medium underline underline-offset-4"
        >
          {t("edit")}
        </Link>
      </div>
      <ProposalView proposal={draft} />
      <PublishForm id={draft.id} days={draft.durationDays} />
    </div>
  );
}

export default async function ProposalPage({
  params,
}: PageProps<"/proposals/[id]">) {
  const t = await getTranslations("ProposalPage");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Suspense fallback={<p>{t("loading")}</p>}>
        <ProposalOrPreview params={params} />
      </Suspense>
    </div>
  );
}
