import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getDraft } from "@/db/proposals";

import { AuthorNeeds, getAuthor } from "../../author";
import { DraftForm } from "../../draft-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DraftForm");
  return { title: t("editTitle") };
}

async function EditDraft({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();

  const author = await getAuthor();
  if (!author.ready) return <AuthorNeeds needs={author.needs} />;
  // Someone else's draft looks the same as one that doesn't exist.
  const draft = await getDraft(author.userId, Number(id));
  if (!draft) notFound();

  const tDrafts = await getTranslations("DraftsPage");
  return (
    <>
      <Link
        href={`/proposals/${draft.id}`}
        className="self-start font-medium underline underline-offset-4"
      >
        {tDrafts("preview")}
      </Link>
      <DraftForm areas={author.areas} draft={draft} />
    </>
  );
}

export default async function EditDraftPage({
  params,
}: PageProps<"/proposals/drafts/[id]">) {
  const t = await getTranslations("DraftForm");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Link
        href="/proposals/drafts"
        className="self-start underline underline-offset-4"
      >
        {t("back")}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">
        {t("editTitle")}
      </h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <EditDraft params={params} />
      </Suspense>
    </div>
  );
}
