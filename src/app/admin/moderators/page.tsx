import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { isAdmin, listPendingApplications } from "@/db/moderators";
import { getSession } from "@/lib/session";

import { ApplicationDecisionForm } from "../../moderation/forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Moderation");
  return { title: t("adminTitle"), robots: { index: false } };
}

async function Applications() {
  const session = await getSession();
  // Only the team, listed in ADMIN_EMAILS, knows this page exists.
  if (!session || !isAdmin(session.user.email)) notFound();
  const [applications, t] = await Promise.all([
    listPendingApplications(),
    getTranslations("Moderation"),
  ]);
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">
        {t("adminTitle")}
      </h1>
      <p className="text-pretty">{t("adminIntro")}</p>
      {applications.length === 0 ? (
        <p>{t("adminEmpty")}</p>
      ) : (
        <ol className="flex flex-col gap-6">
          {applications.map((application) => (
            <li key={application.id}>
              <article
                aria-labelledby={`candidature-${application.id}`}
                className="flex flex-col gap-3 rounded-md border border-current/30 p-4"
              >
                <h2
                  id={`candidature-${application.id}`}
                  className="text-lg font-semibold wrap-break-word"
                >
                  {t("adminApplicant", {
                    name: application.name || application.email,
                    area: t("areaOption", {
                      name: application.areaName,
                      level: t(`levels.${application.areaLevel as "commune"}`),
                    }),
                  })}
                </h2>
                <p className="text-sm break-all">
                  {t("adminContact", {
                    email: application.email,
                    phone: application.phoneNumber ?? "",
                  })}
                </p>
                <p className="text-muted text-sm">
                  {t("adminSent", { date: application.createdAt })}
                </p>
                <blockquote className="border-l-4 border-current/40 pl-4 text-pretty whitespace-pre-line">
                  {application.motivation}
                </blockquote>
                <ApplicationDecisionForm applicationId={application.id} />
              </article>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

export default function AdminModeratorsPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Suspense>
        <Applications />
      </Suspense>
    </div>
  );
}
