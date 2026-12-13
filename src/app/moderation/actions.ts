"use server";

import { refresh, revalidateTag } from "next/cache";

import { decide } from "@/db/moderation";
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
