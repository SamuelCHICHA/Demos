import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getSession } from "@/lib/session";

import { SignInForm } from "./sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignInPage");
  return { title: t("title") };
}

/** Sends people who are already signed in to their account page. */
async function RedirectIfSignedIn() {
  if (await getSession()) redirect("/account");
  return null;
}

export default function SignInPage() {
  const t = useTranslations("SignInPage");

  return (
    <div className="flex max-w-md flex-col gap-6">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <SignInForm />
    </div>
  );
}
