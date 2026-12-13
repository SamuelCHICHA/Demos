import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { applicableAreas, moderatorStatus } from "@/db/moderators";
import { getSession } from "@/lib/session";

import { ApplyForm } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Moderation");
  return { title: t("applyTitle"), description: t("applyIntro") };
}

async function Apply() {
  const [session, t] = await Promise.all([
    getSession(),
    getTranslations("Moderation"),
  ]);
  const blocked = (text: string, href: string, link: string) => (
    <p className="text-pretty">
      {text}{" "}
      <Link href={href} className="font-medium underline underline-offset-4">
        {link}
      </Link>
    </p>
  );
  if (!session) {
    return blocked(
      t("applyBlocked.signedOut"),
      "/sign-in",
      t("applyBlocked.signedOutLink"),
    );
  }
  if (!session.user.phoneNumberVerified) {
    return blocked(
      t("applyBlocked.phone"),
      "/account/phone",
      t("applyBlocked.phoneLink"),
    );
  }
  const [status, areas] = await Promise.all([
    moderatorStatus(session.user.id),
    applicableAreas(session.user.id),
  ]);
  if (areas.length === 0) {
    return blocked(
      t("applyBlocked.noHome"),
      "/account/profile",
      t("applyBlocked.noHomeLink"),
    );
  }
  const moderated = new Set(status.roles.map((role) => role.areaName));
  return (
    <>
      {status.roles.length > 0 && (
        <div className="flex flex-col gap-2">
          <p>
            {t("applyRoles", {
              areas: status.roles.map((role) => role.areaName).join(", "),
            })}
          </p>
          <Link
            href="/moderation"
            className="self-start font-medium underline underline-offset-4"
          >
            {t("applyQueueLink")}
          </Link>
        </div>
      )}
      {status.pending ? (
        <p className="text-pretty">
          {t("applyPending", { area: status.pending.areaName })}
        </p>
      ) : (
        <ApplyForm
          areas={areas
            .filter((area) => !moderated.has(area.name))
            .map((area) => ({
              id: area.id,
              label: t("areaOption", {
                name: area.name,
                level: t(`levels.${area.level as "commune"}`),
              }),
            }))}
        />
      )}
    </>
  );
}

export default async function ApplyPage() {
  const t = await getTranslations("Moderation");
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        {t("applyTitle")}
      </h1>
      <p className="text-pretty">{t("applyIntro")}</p>
      <p className="text-pretty">{t("applyIdCheck")}</p>
      <Link href="/rules" className="self-start underline underline-offset-4">
        {t("rulesLink")}
      </Link>
      <Suspense>
        <Apply />
      </Suspense>
    </div>
  );
}
