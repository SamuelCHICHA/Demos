import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { getHomeArea } from "@/db/home-areas";
import { formatPhone } from "@/lib/phone";
import { getSession } from "@/lib/session";

import { signOutAction } from "../connexion/actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountPage");
  return { title: t("title") };
}

async function AccountDetails() {
  const session = await getSession();
  if (!session) redirect("/connexion");
  const [t, home] = await Promise.all([
    getTranslations("AccountPage"),
    getHomeArea(session.user.id),
  ]);

  return (
    <>
      <p>{t("signedInAs", { email: session.user.email })}</p>
      {session.user.name && (
        <p>{t("displayName", { name: session.user.name })}</p>
      )}
      <p>{home ? t("commune", { name: home.name }) : t("communeMissing")}</p>
      <Link
        href="/compte/profil"
        className="self-start font-medium underline underline-offset-4"
      >
        {t("editProfile")}
      </Link>
      <Link
        href="/propositions/brouillons"
        className="self-start font-medium underline underline-offset-4"
      >
        {t("drafts")}
      </Link>
      {session.user.phoneNumberVerified && session.user.phoneNumber ? (
        <p>
          {t("phoneVerified", { phone: formatPhone(session.user.phoneNumber) })}
        </p>
      ) : (
        <div className="flex flex-col gap-3 rounded-md border border-current/30 p-4">
          <p>{t("phoneMissing")}</p>
          <Link
            href="/compte/telephone"
            className="font-medium underline underline-offset-4"
          >
            {t("verifyPhone")}
          </Link>
        </div>
      )}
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
