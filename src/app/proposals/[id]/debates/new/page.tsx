import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { scheduleBlock } from "@/db/debates";
import { toParisInput } from "@/lib/debates";
import { getSession } from "@/lib/session";

import { getCachedProposal } from "../../../cached";
import { BlockedText } from "../../../debates/blocked-link";
import { ScheduleForm } from "../../../debates/schedule-form";

type Params = Promise<{ id: string }>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DebateForm");
  return { title: t("title"), robots: { index: false } };
}

async function NewDebate({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const proposalId = Number(id);
  const proposal = await getCachedProposal(proposalId);
  if (!proposal) notFound();

  const session = await getSession();
  // Whether debates can be scheduled depends on the time of the request.
  await io();
  const now = new Date();
  const [allowed, t] = await Promise.all([
    scheduleBlock(session?.user.id ?? null, proposalId, now),
    getTranslations("DebateForm"),
  ]);

  return (
    <>
      <p className="text-pretty">
        {t("forProposal", { title: proposal.title })}{" "}
        <Link
          href={`/proposals/${proposalId}`}
          className="font-medium underline underline-offset-4"
        >
          {t("backToProposal")}
        </Link>
      </p>
      {allowed.ok ? (
        <ScheduleForm
          proposalId={proposalId}
          earliest={toParisInput(now)}
          latest={toParisInput(
            new Date(allowed.proposal.endsAt.getTime() - 30 * 60_000),
          )}
        />
      ) : (
        <BlockedText
          text={t(`blocked.${allowed.error}`)}
          link={
            allowed.error === "signedOut"
              ? { href: "/sign-in", label: t("blocked.signedOutLink") }
              : null
          }
        />
      )}
    </>
  );
}

export default async function NewDebatePage({ params }: { params: Params }) {
  const t = await getTranslations("DebateForm");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <NewDebate params={params} />
      </Suspense>
    </div>
  );
}
