import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { argumentBlock, listArguments } from "@/db/arguments";
import { ARGUMENT_SIDES } from "@/lib/arguments";
import type { CommentTarget } from "@/lib/comments";
import { ReportLink } from "@/app/report/report-link";
import { getSession } from "@/lib/session";

import {
  ArgumentForm,
  ConvincingButton,
  DeleteArgument,
  SourcesForm,
} from "./argument-forms";

/** A source link's site, to show instead of the whole address. */
function siteOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * The arguments for and against a proposal or subtext, and a form to add
 * one. Never cached: put it inside Suspense.
 */
export async function ArgumentSection({
  target,
  title,
}: {
  target: CommentTarget;
  title: "title" | "subtextTitle";
}) {
  const session = await getSession();
  const viewerId = session?.user.id ?? null;
  const [sides, blocked, t] = await Promise.all([
    listArguments(target, viewerId),
    argumentBlock(viewerId, target),
    getTranslations("Arguments"),
  ]);
  if (blocked === "notFound") return null;
  const canTakePart = !blocked;

  const blockedLink =
    blocked === "signedOut"
      ? { href: "/sign-in", label: t("blocked.signedOutLink") }
      : blocked === "phone"
        ? { href: "/account/phone", label: t("blocked.phoneLink") }
        : null;

  return (
    <section aria-labelledby="titre-arguments" className="flex flex-col gap-4">
      <h2 id="titre-arguments" className="text-xl font-semibold">
        {t(title)}
      </h2>
      <p className="text-muted text-pretty">{t("intro")}</p>

      <div className="grid gap-6 md:grid-cols-2">
        {ARGUMENT_SIDES.map((side) => (
          <section
            key={side}
            aria-labelledby={`arguments-${side}`}
            className="flex flex-col gap-3"
          >
            <h3 id={`arguments-${side}`} className="text-lg font-semibold">
              {t("sideTitle", {
                side: t(`side.${side}`),
                count: sides[side].length,
              })}
            </h3>
            {sides[side].length === 0 ? (
              <p className="text-muted">{t("noneSide")}</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {sides[side].map((argument) => (
                  <li
                    key={argument.id}
                    id={`argument-${argument.id}`}
                    className="flex flex-col gap-2 rounded-md border border-current/30 p-4"
                  >
                    <p className="font-semibold text-pretty">
                      {argument.claim}
                    </p>
                    <p className="text-pretty whitespace-pre-line">
                      {argument.body}
                    </p>
                    {argument.sources.length === 0 ? (
                      <p className="self-start rounded-sm border border-current px-2 py-0.5 text-sm font-medium">
                        {t("sourceNeeded")}
                      </p>
                    ) : (
                      <div className="text-sm">
                        <p className="text-muted">{t("sources")}</p>
                        <ul className="flex flex-col">
                          {argument.sources.map((source) => (
                            <li key={source}>
                              <a
                                href={source}
                                rel="nofollow ugc noopener noreferrer"
                                className="inline-flex min-h-11 items-center break-all underline underline-offset-4"
                              >
                                {siteOf(source)}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <p className="text-muted text-sm">
                      {t("by", {
                        author: argument.authorName || t("anonymous"),
                      })}
                    </p>
                    <div className="flex flex-wrap items-start gap-x-4">
                      {canTakePart && !argument.mine ? (
                        <ConvincingButton
                          argumentId={argument.id}
                          count={argument.upvotes}
                          upvoted={argument.upvoted}
                        />
                      ) : (
                        argument.upvotes > 0 && (
                          <p className="text-muted text-sm">
                            {t("ownConvincing", { count: argument.upvotes })}
                          </p>
                        )
                      )}
                      {argument.mine ? (
                        <>
                          <SourcesForm
                            argumentId={argument.id}
                            sources={argument.sources}
                          />
                          <DeleteArgument argumentId={argument.id} />
                        </>
                      ) : (
                        <ReportLink kind="argument" id={argument.id} />
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>

      {canTakePart ? (
        <details className="rounded-md border border-current/30 p-4">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">
            {t("add")}
          </summary>
          <div className="pt-4">
            <ArgumentForm target={target} />
          </div>
        </details>
      ) : (
        <p>
          {t(`blocked.${blocked}`)}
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
      )}
    </section>
  );
}
