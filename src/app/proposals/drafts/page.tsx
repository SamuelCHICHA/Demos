import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { listDrafts } from "@/db/proposals";

import { AuthorNeeds, getAuthor } from "../author";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DraftsPage");
  return { title: t("title") };
}

async function Drafts({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  const author = await getAuthor();
  if (!author.ready) return <AuthorNeeds needs={author.needs} />;

  const [drafts, { saved: savedId }, t, tForm, format] = await Promise.all([
    listDrafts(author.userId),
    searchParams,
    getTranslations("DraftsPage"),
    getTranslations("DraftForm"),
    getFormatter(),
  ]);
  const saved = drafts.some((draft) => String(draft.id) === savedId);

  return (
    <>
      {saved && (
        <p role="status" className="font-medium">
          {t("saved")}
        </p>
      )}
      <Link
        href="/proposals/new"
        className="bg-foreground text-background inline-flex min-h-11 items-center self-start rounded-md px-4 font-medium"
      >
        {t("new")}
      </Link>
      {drafts.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {drafts.map((draft) => (
            <li
              key={draft.id}
              className="flex flex-col gap-1 rounded-md border border-current/30 p-4"
            >
              <Link
                href={`/proposals/drafts/${draft.id}`}
                className="text-lg font-medium underline underline-offset-4"
              >
                {draft.title}
              </Link>
              <Link
                href={`/proposals/${draft.id}`}
                className="self-start underline underline-offset-4"
              >
                {t("preview")}
                <span className="sr-only"> : {draft.title}</span>
              </Link>
              <p className="text-muted text-sm">
                {draft.areaLevel === "world"
                  ? draft.areaName
                  : t("level", {
                      name: draft.areaName,
                      level: tForm(`levels.${draft.areaLevel}`),
                    })}
                {" · "}
                {t("updated", {
                  date: format.dateTime(draft.updatedAt, {
                    dateStyle: "long",
                    timeStyle: "short",
                  }),
                })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default async function DraftsPage({
  searchParams,
}: PageProps<"/proposals/drafts">) {
  const t = await getTranslations("DraftsPage");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Drafts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
