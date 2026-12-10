import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getSession } from "@/lib/session";

import { PhoneForm } from "./phone-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("PhonePage");
  return { title: t("title") };
}

/** Only signed-in people without a confirmed number can use this page. */
async function Guard() {
  const session = await getSession();
  if (!session) redirect("/connexion");
  if (session.user.phoneNumberVerified) redirect("/compte");
  return null;
}

export default async function PhonePage() {
  const t = await getTranslations("PhonePage");

  return (
    <div className="flex max-w-md flex-col gap-6">
      <Suspense>
        <Guard />
      </Suspense>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <p className="text-muted text-pretty">{t("privacy")}</p>
      <PhoneForm />
    </div>
  );
}
