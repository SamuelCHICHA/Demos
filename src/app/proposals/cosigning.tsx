import Link from "next/link";
import { io } from "next/cache";
import { getFormatter, getTranslations } from "next-intl/server";

import { type CosignTarget, getCosignStatus } from "@/db/cosigning";
import { getSession } from "@/lib/session";

import { CosignForm } from "./cosign-form";

/** The texts of the box, which differ for proposals and subtexts. */
export type CosignMessages = "ProposalPage.cosign" | "SubtextPage.cosign";

/** Keeps the space of the co-signing box while it loads. */
export function CosigningSkeleton() {
  return (
    <div className="min-h-40 rounded-md border border-current/30" aria-hidden />
  );
}

/**
 * How many people co-signed a proposal or subtext, and what this person can
 * do. Never cached: put it inside Suspense.
 */
export async function Cosigning({
  target,
  messages,
}: {
  target: CosignTarget;
  messages: CosignMessages;
}) {
  const session = await getSession();
  // Whether co-signing is still open depends on the time of the request.
  await io();
  const [status, t, format] = await Promise.all([
    getCosignStatus(target, session?.user.id ?? null, new Date()),
    getTranslations(messages),
    getFormatter(),
  ]);
  if (!status) return null;

  const blockedLink =
    status.blocked === "signedOut"
      ? { href: "/sign-in", label: t("blocked.signedOutLink") }
      : status.blocked === "phone"
        ? { href: "/account/phone", label: t("blocked.phoneLink") }
        : null;

  return (
    <section
      aria-labelledby="titre-soutiens"
      className="flex flex-col gap-3 rounded-md border border-current/30 p-4"
    >
      <h2 id="titre-soutiens" className="text-xl font-semibold">
        {t("title")}
      </h2>
      <p id="soutiens-progression" className="font-medium">
        {t("progress", {
          count: status.count,
          threshold: status.threshold,
        })}
      </p>
      <progress
        value={Math.min(status.count, status.threshold)}
        max={status.threshold}
        aria-labelledby="soutiens-progression"
        className="h-3 w-full accent-current"
      >
        {format.number(Math.min(status.count / status.threshold, 1), {
          style: "percent",
        })}
      </progress>
      {status.qualified ? (
        <p>{t("qualified")}</p>
      ) : (
        <p className="text-muted text-sm text-pretty">{t("explain")}</p>
      )}
      {status.blocked ? (
        !status.qualified && (
          <p>
            {t(`blocked.${status.blocked}`)}
            {blockedLink && (
              <>
                {" "}
                <Link
                  href={blockedLink.href}
                  className="font-medium underline underline-offset-4"
                >
                  {blockedLink.label}
                </Link>
              </>
            )}
          </p>
        )
      ) : (
        <CosignForm
          target={target}
          messages={messages}
          cosigned={status.cosigned}
        />
      )}
    </section>
  );
}
