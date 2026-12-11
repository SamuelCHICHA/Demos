import { io } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { getSubtextResults, getVoteStatus, type VoteTarget } from "@/db/votes";
import { getSession } from "@/lib/session";

import { VoteForm } from "./vote-form";

/**
 * The vote on a proposal or subtext: when it opens, the form while it is
 * open, and who can vote. Never cached: put it inside Suspense.
 */
export async function VoteSection({ target }: { target: VoteTarget }) {
  const session = await getSession();
  // Whether the vote is open depends on the time of the request.
  await io();
  const [status, t] = await Promise.all([
    getVoteStatus(target, session?.user.id ?? null),
    getTranslations("Votes"),
  ]);
  if (!status) return null;
  const result =
    target.kind === "subtext" && status.state === "closed"
      ? (await getSubtextResults(status.proposalId)).get(target.id)
      : undefined;
  // A subtext that was never put to the vote has nothing to show here.
  if (
    target.kind === "subtext" &&
    status.state === "closed" &&
    status.voters === 0
  ) {
    return null;
  }

  const blockedLink =
    status.blocked === "signedOut"
      ? { href: "/sign-in", label: t("blocked.signedOutLink") }
      : status.blocked === "phone"
        ? { href: "/account/phone", label: t("blocked.phoneLink") }
        : status.blocked === "notInArea"
          ? { href: "/account/profile", label: t("blocked.profileLink") }
          : null;

  return (
    <section
      aria-labelledby="titre-vote"
      className="flex flex-col gap-3 rounded-md border-2 border-current/60 p-4"
    >
      <h2 id="titre-vote" className="text-xl font-semibold">
        {target.kind === "proposal" ? t("proposalTitle") : t("subtextTitle")}
      </h2>
      {status.state === "notOpen" && (
        <p className="text-pretty">{t("notOpen", { date: status.opensAt })}</p>
      )}
      {status.state === "notQualified" && (
        <p className="text-pretty">
          {t("notQualified", { date: status.closesAt })}
        </p>
      )}
      {status.state === "closed" && (
        <p className="text-pretty">
          {target.kind === "proposal"
            ? t("closedProposal")
            : t("closedSubtext")}
          {target.kind === "proposal" && (
            <>
              {" "}
              <Link
                href={`/proposals/${target.id}/results`}
                className="font-medium underline underline-offset-4"
              >
                {t("resultsLink")}
              </Link>
            </>
          )}
        </p>
      )}
      {result && (
        <p className="font-medium text-pretty">
          {t("outcomeDetail", {
            outcome: t(`outcomes.${result.outcome}`),
            ...result.tally,
          })}
        </p>
      )}
      {status.state === "open" && (
        <>
          <p className="text-pretty">{t("open", { date: status.closesAt })}</p>
          <p className="text-muted text-sm text-pretty">{t("secret")}</p>
          {status.blocked ? (
            <p className="text-pretty">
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
          ) : (
            <VoteForm
              target={target}
              myVote={status.myVote}
              votedBy={status.votedBy}
            />
          )}
        </>
      )}
      {status.state !== "notOpen" && status.state !== "notQualified" && (
        <p className="text-muted text-sm">
          {t("voters", { count: status.voters })}
        </p>
      )}
    </section>
  );
}
