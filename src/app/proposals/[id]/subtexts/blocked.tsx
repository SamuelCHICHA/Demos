import Link from "next/link";
import { getTranslations } from "next-intl/server";

import type { SubtextBlock } from "@/db/subtexts";

/** Why this person can't file a subtext, with a link to fix it if any. */
export async function SubtextBlocked({ reason }: { reason: SubtextBlock }) {
  const t = await getTranslations("SubtextForm.blocked");
  const link =
    reason === "signedOut"
      ? { href: "/sign-in", label: t("signedOutLink") }
      : reason === "phone"
        ? { href: "/account/phone", label: t("phoneLink") }
        : null;
  return (
    <p className="text-pretty">
      {t(reason)}
      {link && (
        <>
          {" "}
          <Link
            href={link.href}
            className="font-medium underline underline-offset-4"
          >
            {link.label}
          </Link>
        </>
      )}
    </p>
  );
}
