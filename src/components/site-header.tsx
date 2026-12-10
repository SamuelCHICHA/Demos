import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { AccountLink } from "./account-link";

import { NavLink } from "./nav-link";

export function SiteHeader() {
  const t = useTranslations("Layout");

  return (
    <header className="border-b border-current/15">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-3">
        <Link
          href="/"
          aria-label={t("home")}
          className="inline-flex min-h-11 items-center text-xl font-semibold tracking-tight"
        >
          Demos
        </Link>
        <nav aria-label={t("primaryNavigation")}>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            <li>
              <NavLink href="/">{t("nav.home")}</NavLink>
            </li>
            <li>
              <NavLink href="/proposals">{t("nav.proposals")}</NavLink>
            </li>
            <li>
              <NavLink href="/rules">{t("nav.rules")}</NavLink>
            </li>
            <li>
              <Suspense
                fallback={
                  <span className="inline-flex min-h-11 items-center" />
                }
              >
                <AccountLink />
              </Suspense>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
