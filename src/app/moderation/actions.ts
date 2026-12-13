"use server";

import { refresh, revalidateTag } from "next/cache";

import { decide } from "@/db/moderation";
import {
  applyToModerate,
  callRemovalVote,
  castRemovalBallot,
  contestDecision,
  decideApplication,
  isAdmin,
  setStatement,
  voteOnAppeal,
} from "@/db/moderators";
import { allowAttempt } from "@/lib/rate-limit";
import { parseTarget, type DecisionError } from "@/lib/moderation";
import { getSession } from "@/lib/session";

export type DecisionState = {
  error?: DecisionError | "notFound" | "notModerator" | "own" | "unexpected";
};

export async function decideAction(
  _previous: DecisionState,
  formData: FormData,
): Promise<DecisionState> {
  const session = await getSession();
  if (!session) return { error: "notModerator" };
  const target = parseTarget(formData.get("kind"), formData.get("id"));
  if (!target) return { error: "notFound" };
  try {
    const result = await decide(session.user.id, {
      ...target,
      decision: String(formData.get("decision") ?? ""),
      rule: Number(formData.get("rule")),
      reason: String(formData.get("reason") ?? ""),
    });
    if (!result.ok) return { error: result.error };
    // The proposal's pages may show the removed content: serve them fresh.
    revalidateTag(`proposal:${result.proposalId}`, { expire: 0 });
    refresh();
    return {};
  } catch (error) {
    console.error("Could not save a decision", (error as Error).message);
    return { error: "unexpected" };
  }
}

export type FormState = { error?: string; done?: boolean };

const idOf = (value: FormDataEntryValue | null) => {
  const text = String(value ?? "");
  return /^\d{1,9}$/.test(text) ? Number(text) : null;
};

export async function applyAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "phone" };
  const areaId = idOf(formData.get("areaId"));
  if (areaId === null) return { error: "area" };
  try {
    const result = await applyToModerate(session.user.id, {
      areaId,
      motivation: String(formData.get("motivation") ?? ""),
      acceptedRulebook: formData.get("rulebook") === "on",
    });
    if (!result.ok) return { error: result.error };
    refresh();
    return { done: true };
  } catch (error) {
    console.error("Could not save an application", (error as Error).message);
    return { error: "unexpected" };
  }
}

export async function decideApplicationAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session || !isAdmin(session.user.email)) return { error: "notFound" };
  const id = idOf(formData.get("applicationId"));
  if (id === null) return { error: "notFound" };
  const approve = formData.get("decision") === "approve";
  if (approve && formData.get("checked") !== "on") return { error: "checked" };
  const done = await decideApplication(id, approve);
  if (!done) return { error: "notFound" };
  refresh();
  return { done: true };
}

export async function contestAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const actionId = idOf(formData.get("actionId"));
  if (actionId === null) return { error: "notFound" };
  try {
    if (!(await allowAttempt(`appeal:${session.user.id}`, 10, 86_400))) {
      return { error: "tooMany" };
    }
    const result = await contestDecision(
      session.user.id,
      actionId,
      String(formData.get("reason") ?? ""),
    );
    if (!result.ok) return { error: result.error };
    refresh();
    return { done: true };
  } catch (error) {
    console.error("Could not save an appeal", (error as Error).message);
    return { error: "unexpected" };
  }
}

export async function judgeAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "notFound" };
  const appealId = idOf(formData.get("appealId"));
  const vote = formData.get("vote");
  if (appealId === null || (vote !== "upheld" && vote !== "reversed")) {
    return { error: "notFound" };
  }
  const result = await voteOnAppeal(session.user.id, appealId, vote);
  if (!result.ok) return { error: result.error };
  if (result.outcome)
    revalidateTag(`proposal:${result.proposalId}`, { expire: 0 });
  refresh();
  return { done: true };
}

export async function callRemovalAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "notModerator" };
  const appealId = idOf(formData.get("appealId"));
  if (appealId === null) return { error: "notFound" };
  const result = await callRemovalVote(
    session.user.id,
    appealId,
    String(formData.get("reason") ?? ""),
  );
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function removalBallotAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "notModerator" };
  const voteId = idOf(formData.get("voteId"));
  const choice = formData.get("choice");
  if (voteId === null || (choice !== "yes" && choice !== "no")) {
    return { error: "notFound" };
  }
  const result = await castRemovalBallot(
    session.user.id,
    voteId,
    choice === "yes",
  );
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}

export async function statementAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "notFound" };
  const voteId = idOf(formData.get("voteId"));
  if (voteId === null) return { error: "notFound" };
  const result = await setStatement(
    session.user.id,
    voteId,
    String(formData.get("statement") ?? ""),
  );
  if (!result.ok) return { error: result.error };
  refresh();
  return { done: true };
}
