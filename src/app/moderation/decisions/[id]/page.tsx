import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getDecision } from "@/db/moderators";
import { getSession } from "@/lib/session";

import { CallRemovalForm, ContestForm } from "../../forms";
import { RemovalVoteEntry } from "../../removal-vote-entry";

type Params = PageProps<"/moderation/decisions/[id]">["params"];

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations("Moderation");
  return { title: t("decisionTitle", { id }) };
}

async function Decision({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const session = await getSession();
  const [decision, t, format] = await Promise.all([
    getDecision(Number(id), session?.user.id ?? null),
    getTranslations("Moderation"),
    getFormatter(),
  ]);
  if (!decision) notFound();
  const canContest =
    !decision.appealId &&
    !decision.isTheModerator &&
    session?.user.phoneNumberVerified;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">
        {t("decisionTitle", { id: decision.id })}
      </h1>
      <section
        aria-labelledby="titre-decision"
        className="flex flex-col gap-1 rounded-md border border-current/30 p-4"
      >
        <h2 id="titre-decision" className="font-semibold text-pretty">
          {t(`logDecision.${decision.decision}`)} :{" "}
          {t("logEntryTitle", { kind: t(`kinds.${decision.kind}`) })}
          <Link
            href={`/proposals/${decision.proposalId}`}
            className="underline underline-offset-4"
          >
            {decision.proposalTitle}
          </Link>
        </h2>
        <p className="text-muted text-sm">
          <time dateTime={decision.createdAt.toISOString()}>
            {format.dateTime(decision.createdAt, {
              dateStyle: "long",
              timeStyle: "short",
            })}
          </time>{" "}
          · {t("logModerator", { number: decision.moderatorNumber })}
        </p>
        <p>
          {t("logRule", {
            number: decision.ruleNumber,
            title: decision.ruleTitle,
          })}
        </p>
        <p className="text-pretty whitespace-pre-line">{decision.reason}</p>
      </section>

      <section
        aria-labelledby="titre-contestation"
        className="flex flex-col gap-3"
      >
        <h2 id="titre-contestation" className="text-xl font-semibold">
          {t("appealTitle")}
        </h2>
        {!decision.appealId ? (
          <>
            <p>{t("appealNone")}</p>
            <p className="text-pretty">{t("contestIntro")}</p>
            {canContest ? (
              <ContestForm actionId={decision.id} />
            ) : (
              !decision.isTheModerator && (
                <p className="text-pretty">{t("contestBlocked")}</p>
              )
            )}
          </>
        ) : decision.appealOutcome ? (
          <p>
            {t(
              decision.appealOutcome === "upheld"
                ? "appealUpheld"
                : "appealReversed",
              {
                count: decision.panelSize,
                date: decision.appealDecidedAt ?? decision.createdAt,
              },
            )}
          </p>
        ) : (
          <p>
            {t("appealPending", {
              count: decision.panelSize,
              date: decision.appealCreatedAt ?? decision.createdAt,
            })}
          </p>
        )}
      </section>

      {decision.appealId && (
        <section
          aria-labelledby="titre-revocation"
          className="flex flex-col gap-3"
        >
          <h2 id="titre-revocation" className="text-xl font-semibold">
            {t("removalTitle")}
          </h2>
          <p className="text-pretty">{t("removalIntro")}</p>
          {decision.removalVotes.length > 0 && (
            <ol className="flex flex-col gap-4">
              {decision.removalVotes.map((vote) => (
                <li key={vote.id}>
                  <RemovalVoteEntry vote={vote} />
                </li>
              ))}
            </ol>
          )}
          {decision.canCallVote && (
            <div className="flex flex-col gap-3">
              <h3 className="text-lg font-semibold">{t("callTitle")}</h3>
              <p className="text-pretty">{t("callIntro")}</p>
              <CallRemovalForm appealId={decision.appealId} />
            </div>
          )}
        </section>
      )}

      <Link
        href="/moderation/log"
        className="self-start underline underline-offset-4"
      >
        {t("logTitle")}
      </Link>
    </>
  );
}

export default function DecisionPage({ params }: { params: Params }) {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Suspense>
        <Decision params={params} />
      </Suspense>
    </div>
  );
}
