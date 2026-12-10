import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/session";

import { signOutAction } from "../connexion/actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("title") };
}

async function AccountDetails() {
  const session = await getSession();
  if (!session) redirect("/connexion");
  const t = await getTranslations("AccountPage");

  return (
    <>
      <p>{t("signedInAs", { email: session.user.email })}</p>
      <form action={signOutAction}>
        <Button type="submit" variant="secondary">
          {t("signOut")}
        </Button>
      </form>
    </>
  );
}

export default async function AccountPage() {
  const t = await getTranslations("AccountPage");

  return (
    <div className="flex max-w-md flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <AccountDetails />
      </Suspense>
    </div>
  );
}
