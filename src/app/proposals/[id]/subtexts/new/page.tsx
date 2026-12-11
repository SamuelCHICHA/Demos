import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getSubtextFormData, subtextBlock } from "@/db/subtexts";
import { getSession } from "@/lib/session";

import { SubtextBlocked } from "../blocked";
import { SubtextForm } from "../subtext-form";

type Params = Promise<{ id: string }>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SubtextForm");
  return { title: t("title"), robots: { index: false } };
}

async function NewSubtext({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const proposalId = Number(id);

  const session = await getSession();
  // Whether co-writing is open depends on the time of the request.
  await io();
  const [data, blocked, t] = await Promise.all([
    getSubtextFormData(proposalId),
    subtextBlock(session?.user.id ?? null, proposalId, new Date()),
    getTranslations("SubtextForm"),
  ]);
  if (!data) notFound();

  return (
    <>
      <p className="text-pretty">
        {t("forProposal", { title: data.proposal.title })}{" "}
        <Link
          href={`/proposals/${proposalId}`}
          className="font-medium underline underline-offset-4"
        >
          {t("backToProposal")}
        </Link>
      </p>
      {blocked ? (
        <SubtextBlocked reason={blocked} />
      ) : (
        <SubtextForm proposalId={proposalId} points={data.points} />
      )}
    </>
  );
}

export default async function NewSubtextPage({ params }: { params: Params }) {
  const t = await getTranslations("SubtextForm");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <NewSubtext params={params} />
      </Suspense>
    </div>
  );
}
