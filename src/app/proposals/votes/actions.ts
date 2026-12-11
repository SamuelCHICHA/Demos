"use server";

import { refresh } from "next/cache";

import { castVote, type VoteBlock, type VoteTarget } from "@/db/votes";
import { allowAttempt } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { VOTE_CHOICES, type VoteChoice } from "@/lib/votes";

export type VoteState = {
  error?: VoteBlock | "missing" | "lostBallot" | "tooMany" | "unexpected";
  /** The new verification code, shown once. */
  receipt?: string;
  changed?: boolean;
};

/** At most this many votes or changes an hour, on any question. */
const VOTES_PER_HOUR = 60;

export async function castVoteAction(
  _previous: VoteState,
  formData: FormData,
): Promise<VoteState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const kind = formData.get("kind");
  const id = String(formData.get("id") ?? "");
  if ((kind !== "proposal" && kind !== "subtext") || !/^\d{1,9}$/.test(id)) {
    return { error: "notFound" };
  }
  const target: VoteTarget = { kind, id: Number(id) };
  const choice = String(formData.get("choice") ?? "");
  if (!(VOTE_CHOICES as readonly string[]).includes(choice)) {
    return { error: "missing" };
  }

  try {
    if (
      !(await allowAttempt(`vote:${session.user.id}`, VOTES_PER_HOUR, 3600))
    ) {
      return { error: "tooMany" };
    }
    const result = await castVote(
      session.user.id,
      target,
      choice as VoteChoice,
    );
    if (!result.ok) return { error: result.error };
    refresh();
    return { receipt: result.receipt, changed: result.changed };
  } catch (error) {
    // Never log the choice.
    console.error("Could not cast a vote", (error as Error).message);
    return { error: "unexpected" };
  }
}
