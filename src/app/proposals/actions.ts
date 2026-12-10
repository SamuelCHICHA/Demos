"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { publishDraft, saveDraft } from "@/db/proposals";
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
  if (!session) redirect("/sign-in");
  if (!session.user.phoneNumberVerified) redirect("/account/phone");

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
    if (result.error === "notFound") redirect("/proposals/drafts");
    return { error: result.error, values };
  }
  redirect(`/proposals/drafts?saved=${result.id}`);
}

export type PublishState = {
  error?:
    "notConfirmed" | "notYourArea" | "notFound" | "tooMany" | "unexpected";
};

/** At most this many publications a day for each person. */
const PUBLICATIONS_PER_DAY = 5;

export async function publishDraftAction(
  _previous: PublishState,
  formData: FormData,
): Promise<PublishState> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!session.user.phoneNumberVerified) redirect("/account/phone");

  const idValue = String(formData.get("id") ?? "");
  if (!/^\d{1,9}$/.test(idValue)) return { error: "notFound" };
  const id = Number(idValue);
  if (formData.get("confirm") !== "on") return { error: "notConfirmed" };

  let result: Awaited<ReturnType<typeof publishDraft>>;
  try {
    if (
      !(await allowAttempt(
        `publish:${session.user.id}`,
        PUBLICATIONS_PER_DAY,
        86_400,
      ))
    ) {
      return { error: "tooMany" };
    }
    result = await publishDraft(session.user.id, id);
  } catch (error) {
    console.error("Could not publish a proposal", error);
    return { error: "unexpected" };
  }
  if (!result.ok) return { error: result.error };

  // The public page may have been cached as "not found" before.
  updateTag(`proposal:${id}`);
  redirect(`/proposals/${id}`);
}
