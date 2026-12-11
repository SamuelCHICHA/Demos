"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import type { VoteTarget } from "@/db/votes";
import { VOTE_CHOICES, type VoteChoice } from "@/lib/votes";

import { castVoteAction, type VoteState } from "./actions";

/** Pour, Contre or Abstention, which the person can change. */
export function VoteForm({
  target,
  myVote: currentVote,
  votedBy,
}: {
  target: VoteTarget;
  myVote: VoteChoice | null;
  /** Who cast the current vote: the person, or their delegate for them. */
  votedBy: "self" | "delegate" | null;
}) {
  // A vote cast by their delegate is theirs to replace, with any choice.
  const myVote = votedBy === "self" ? currentVote : null;
  const t = useTranslations("Votes");
  const id = useId();
  const [state, formAction, isPending] = useActionState<VoteState, FormData>(
    castVoteAction,
    {},
  );
  const [choice, setChoice] = useState<VoteChoice | null>(myVote);

  const error = !state.error
    ? null
    : ["missing", "lostBallot", "tooMany", "unexpected"].includes(state.error)
      ? t(`errors.${state.error}` as Parameters<typeof t>[0])
      : t(`blocked.${state.error}` as Parameters<typeof t>[0]);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="kind" value={target.kind} />
      <input type="hidden" name="id" value={target.id} />
      <fieldset
        aria-describedby={error ? `${id}-erreur` : undefined}
        className="flex flex-col gap-1"
      >
        <legend className="mb-1 font-medium">
          {myVote
            ? t("legendChange", { choice: t(`choices.${myVote}`) })
            : currentVote && votedBy === "delegate"
              ? t("legendDelegate", { choice: t(`choices.${currentVote}`) })
              : t("legend")}
        </legend>
        <div className="flex flex-wrap gap-x-6">
          {VOTE_CHOICES.map((value) => (
            <div key={value} className="flex items-center gap-3">
              <input
                id={`${id}-${value}`}
                name="choice"
                type="radio"
                value={value}
                required
                checked={choice === value}
                onChange={() => setChoice(value)}
                className="size-5 shrink-0 accent-current"
              />
              <label htmlFor={`${id}-${value}`} className="py-2.5">
                {t(`choices.${value}`)}
              </label>
            </div>
          ))}
        </div>
      </fieldset>
      <p
        id={`${id}-erreur`}
        role="alert"
        className="text-danger font-medium empty:hidden"
      >
        {error}
      </p>
      <Button
        type="submit"
        isDisabled={isPending || (myVote !== null && choice === myVote)}
        className="self-start"
      >
        {myVote ? t("change") : t("submit")}
      </Button>
      <div role="status" className="empty:hidden">
        {state.receipt && (
          <div className="flex flex-col gap-2 rounded-md border border-current p-4">
            <p className="font-medium">
              {state.changed ? t("changed") : t("saved")}
            </p>
            <p>
              {t("receiptTitle")} :{" "}
              <strong className="font-mono text-lg tracking-wider">
                {state.receipt}
              </strong>
            </p>
            <p className="text-muted text-sm text-pretty">
              {t("receiptExplain")}
            </p>
          </div>
        )}
      </div>
    </form>
  );
}
