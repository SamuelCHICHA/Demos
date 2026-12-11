"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { type CosignBlock, setCosigned } from "@/db/cosigning";
import { publishDraft, saveDraft } from "@/db/proposals";
import { createSubtext, type SubtextBlock } from "@/db/subtexts";
import {
  type DraftErrors,
  type DraftValues,
  readDraftValues,
  validateDraft,
} from "@/lib/proposal-draft";
import { allowAttempt } from "@/lib/rate-limit";
import {
  readSubtextValues,
  type SubtextErrors,
  type SubtextValues,
  validateSubtext,
} from "@/lib/subtext";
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

export type CosignState = {
  error?: CosignBlock | "notFound" | "tooMany" | "unexpected";
  done?: "added" | "removed";
};

/** At most this many co-signs and withdrawals an hour for each person. */
const COSIGN_CHANGES_PER_HOUR = 30;

export async function cosignAction(
  _previous: CosignState,
  formData: FormData,
): Promise<CosignState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };

  const idValue = String(formData.get("id") ?? "");
  if (!/^\d{1,9}$/.test(idValue)) return { error: "notFound" };
  const kind = formData.get("kind") === "subtext" ? "subtext" : "proposal";
  const withdraw = formData.get("withdraw") === "true";

  let result: Awaited<ReturnType<typeof setCosigned>>;
  try {
    if (
      !(await allowAttempt(
        `cosign:${session.user.id}`,
        COSIGN_CHANGES_PER_HOUR,
        3600,
      ))
    ) {
      return { error: "tooMany" };
    }
    result = await setCosigned(
      session.user.id,
      { kind, id: Number(idValue) },
      { withdraw },
    );
  } catch (error) {
    console.error("Could not change a co-signature", error);
    return { error: "unexpected" };
  }
  if (!result.ok) return { error: result.error };

  // A proposal that just qualified changed stage: clear its cached page.
  if (kind === "proposal" && result.status.qualified) {
    updateTag(`proposal:${idValue}`);
  }
  // Show the new count.
  refresh();
  return { done: withdraw ? "removed" : "added" };
}

export type SubtextState = {
  errors?: SubtextErrors;
  error?: SubtextBlock | "pointNotFound" | "tooMany" | "unexpected";
  /** What was sent, so the form shows it again after an error. */
  values?: SubtextValues;
};

/** At most this many subtexts a day for each person. */
const SUBTEXTS_PER_DAY = 10;

export async function createSubtextAction(
  _previous: SubtextState,
  formData: FormData,
): Promise<SubtextState> {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const values = readSubtextValues(formData);
  const proposalValue = String(formData.get("proposal") ?? "");
  if (!/^\d{1,9}$/.test(proposalValue)) return { error: "notFound", values };
  const proposalId = Number(proposalValue);

  const checked = validateSubtext(values);
  if (!checked.ok) return { errors: checked.errors, values };

  let result: Awaited<ReturnType<typeof createSubtext>>;
  try {
    if (
      !(await allowAttempt(
        `subtext:${session.user.id}`,
        SUBTEXTS_PER_DAY,
        86_400,
      ))
    ) {
      return { error: "tooMany", values };
    }
    result = await createSubtext(session.user.id, proposalId, checked.subtext);
  } catch (error) {
    console.error("Could not create a subtext", error);
    return { error: "unexpected", values };
  }
  if (!result.ok) return { error: result.error, values };

  redirect(`/proposals/${proposalId}/subtexts/${result.id}?created=1`);
}
