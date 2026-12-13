import Link from "next/link";
import { useTranslations } from "next-intl";

export function SiteFooter() {
  const t = useTranslations("Layout.footer");

  return (
    <footer className="text-muted border-t border-current/15 text-sm">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-6">
        <p>{t("pilot")}</p>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          <li>
            <Link
              href="/moderation/log"
              className="underline underline-offset-4"
            >
              {t("moderationLog")}
            </Link>
          </li>
          <li>
            <a
              href="https://www.gnu.org/licenses/agpl-3.0.html"
              className="underline underline-offset-4"
            >
              {t("codeLicence")}
            </a>
          </li>
          <li>
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr"
              className="underline underline-offset-4"
            >
              {t("textLicence")}
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
