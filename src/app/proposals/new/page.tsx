import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AuthorNeeds, getAuthor } from "../author";
import { DraftForm } from "../draft-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DraftForm");
  return { title: t("newTitle") };
}

async function NewDraft() {
  const author = await getAuthor();
  if (!author.ready) return <AuthorNeeds needs={author.needs} />;
  return <DraftForm areas={author.areas} />;
}

export default async function NewProposalPage() {
  const t = await getTranslations("DraftForm");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("newTitle")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <NewDraft />
      </Suspense>
    </div>
  );
}
