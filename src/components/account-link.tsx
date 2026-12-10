import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/session";

import { NavLink } from "./nav-link";

/** "Se connecter" for visitors, "Mon compte" once signed in. */
export async function AccountLink() {
  const [session, t] = await Promise.all([
    getSession(),
    getTranslations("Layout.nav"),
  ]);

  return session ? (
    <NavLink href="/compte">{t("account")}</NavLink>
  ) : (
    <NavLink href="/connexion">{t("signIn")}</NavLink>
  );
}
