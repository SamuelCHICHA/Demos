"use server";

import { redirect } from "next/navigation";

import { saveDraft } from "@/db/proposals";
import {
  type DraftErrors,
  type DraftValues,
  readDraftValues,
  validateDraft,
} from "@/lib/proposal-draft";
import { allowAttempt } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";

export type DraftState = {
  errors?: DraftErrors;
  error?: "notYourArea" | "tooMany" | "unexpected";
  /** What was sent, so the form shows it again after an error. */
  values?: DraftValues;
};

/** At most this many saves an hour, so drafts cannot be used to flood. */
const SAVES_PER_HOUR = 60;

export async function saveDraftAction(
  _previous: DraftState,
  formData: FormData,
): Promise<DraftState> {
  const session = await getSession();
  if (!session) redirect("/connexion");
  if (!session.user.phoneNumberVerified) redirect("/compte/telephone");

  const values = readDraftValues(formData);
  const idValue = String(formData.get("id") ?? "");
  const id = /^\d+$/.test(idValue) ? Number(idValue) : undefined;

  const checked = validateDraft(values);
  if (!checked.ok) return { errors: checked.errors, values };

  let result: Awaited<ReturnType<typeof saveDraft>>;
  try {
    if (
      !(await allowAttempt(`draft:${session.user.id}`, SAVES_PER_HOUR, 3600))
    ) {
      return { error: "tooMany", values };
    }
    result = await saveDraft(session.user.id, checked.draft, id);
  } catch (error) {
    console.error("Could not save a proposal draft", error);
    return { error: "unexpected", values };
  }

  if (!result.ok) {
    // Someone else's draft, or one already published: back to the list.
    if (result.error === "notFound") redirect("/propositions/brouillons");
    return { error: result.error, values };
  }
  redirect(`/propositions/brouillons?enregistre=${result.id}`);
}
