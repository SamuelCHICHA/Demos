"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import {
  addArgument,
  type ArgumentBlock,
  deleteArgument,
  setArgumentSources,
  setArgumentUpvoted,
} from "@/db/arguments";
import {
  addComment,
  type CommentBlock,
  deleteComment,
  setUpvoted,
} from "@/db/comments";
import { type CosignBlock, setCosigned } from "@/db/cosigning";
import { publishDraft, saveDraft } from "@/db/proposals";
import { createSubtext, type SubtextBlock } from "@/db/subtexts";
import {
  type DraftErrors,
  type DraftValues,
  checkLength,
  cleanText,
  readDraftValues,
  validateDraft,
} from "@/lib/proposal-draft";
import {
  type ArgumentErrors,
  type ArgumentValues,
  parseSources,
  readArgumentValues,
  validateArgument,
} from "@/lib/arguments";
import { COMMENT_LIMITS, type CommentTarget } from "@/lib/comments";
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

export type CommentState = {
  error?:
    | CommentBlock
    | CommentFieldError
    | "parentNotFound"
    | "own"
    | "tooMany"
    | "unexpected";
  done?: boolean;
  /** What was sent, so the form shows it again after an error. */
  body?: string;
};

type CommentFieldError = "missing" | "tooShort" | "tooLong";

/** At most this many comments an hour, and this many helpful marks. */
const COMMENTS_PER_HOUR = 20;
const UPVOTES_PER_HOUR = 120;

/** The comment target in a form: a proposal, maybe a subtext of it. */
function readCommentTarget(formData: FormData): CommentTarget | null {
  const proposal = String(formData.get("proposal") ?? "");
  const subtext = String(formData.get("subtext") ?? "");
  if (!/^\d{1,9}$/.test(proposal)) return null;
  if (subtext && !/^\d{1,9}$/.test(subtext)) return null;
  return {
    proposalId: Number(proposal),
    subtextId: subtext ? Number(subtext) : undefined,
  };
}

function readId(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? "");
  return /^\d{1,9}$/.test(value) ? Number(value) : undefined;
}

export async function addCommentAction(
  _previous: CommentState,
  formData: FormData,
): Promise<CommentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const target = readCommentTarget(formData);
  if (!target) return { error: "notFound" };
  const parentValue = formData.get("parent");
  const parentId = readId(formData, "parent");
  if (parentValue && parentId === undefined) return { error: "parentNotFound" };

  const body = cleanText(String(formData.get("body") ?? ""));
  const lengthError = checkLength(body, COMMENT_LIMITS);
  if (lengthError && lengthError !== "invalid") {
    return { error: lengthError, body };
  }

  let result: Awaited<ReturnType<typeof addComment>>;
  try {
    if (
      !(await allowAttempt(
        `comment:${session.user.id}`,
        COMMENTS_PER_HOUR,
        3600,
      ))
    ) {
      return { error: "tooMany", body };
    }
    result = await addComment(session.user.id, target, body, { parentId });
  } catch (error) {
    console.error("Could not add a comment", error);
    return { error: "unexpected", body };
  }
  if (!result.ok) return { error: result.error, body };

  refresh();
  return { done: true };
}

export async function upvoteCommentAction(
  _previous: CommentState,
  formData: FormData,
): Promise<CommentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const id = readId(formData, "id");
  if (id === undefined) return { error: "notFound" };
  const remove = formData.get("remove") === "true";

  try {
    if (
      !(await allowAttempt(`upvote:${session.user.id}`, UPVOTES_PER_HOUR, 3600))
    ) {
      return { error: "tooMany" };
    }
    const result = await setUpvoted(session.user.id, id, { remove });
    if (!result.ok) return { error: result.error };
  } catch (error) {
    console.error("Could not mark a comment as helpful", error);
    return { error: "unexpected" };
  }
  refresh();
  return { done: true };
}

export async function deleteCommentAction(
  _previous: CommentState,
  formData: FormData,
): Promise<CommentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const id = readId(formData, "id");
  if (id === undefined) return { error: "notFound" };
  try {
    if (!(await deleteComment(session.user.id, id))) {
      return { error: "notFound" };
    }
  } catch (error) {
    console.error("Could not delete a comment", error);
    return { error: "unexpected" };
  }
  refresh();
  return { done: true };
}

export type ArgumentState = {
  errors?: ArgumentErrors;
  error?: ArgumentBlock | "own" | "tooMany" | "unexpected";
  done?: boolean;
  /** What was sent, so the form shows it again after an error. */
  values?: ArgumentValues;
};

/** At most this many arguments an hour. */
const ARGUMENTS_PER_HOUR = 10;

export async function addArgumentAction(
  _previous: ArgumentState,
  formData: FormData,
): Promise<ArgumentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const target = readCommentTarget(formData);
  if (!target) return { error: "notFound" };

  const values = readArgumentValues(formData);
  const checked = validateArgument(values);
  if (!checked.ok) return { errors: checked.errors, values };

  try {
    if (
      !(await allowAttempt(
        `argument:${session.user.id}`,
        ARGUMENTS_PER_HOUR,
        3600,
      ))
    ) {
      return { error: "tooMany", values };
    }
    const result = await addArgument(session.user.id, target, checked.argument);
    if (!result.ok) return { error: result.error, values };
  } catch (error) {
    console.error("Could not add an argument", error);
    return { error: "unexpected", values };
  }
  refresh();
  return { done: true };
}

export async function upvoteArgumentAction(
  _previous: ArgumentState,
  formData: FormData,
): Promise<ArgumentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const id = readId(formData, "id");
  if (id === undefined) return { error: "notFound" };
  const remove = formData.get("remove") === "true";
  try {
    if (
      !(await allowAttempt(`upvote:${session.user.id}`, UPVOTES_PER_HOUR, 3600))
    ) {
      return { error: "tooMany" };
    }
    const result = await setArgumentUpvoted(session.user.id, id, { remove });
    if (!result.ok) return { error: result.error };
  } catch (error) {
    console.error("Could not mark an argument as convincing", error);
    return { error: "unexpected" };
  }
  refresh();
  return { done: true };
}

export async function setSourcesAction(
  _previous: ArgumentState,
  formData: FormData,
): Promise<ArgumentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const id = readId(formData, "id");
  if (id === undefined) return { error: "notFound" };
  const raw = String(formData.get("sources") ?? "");
  const sources = parseSources(raw);
  if (!sources.ok) {
    return {
      errors: { sources: sources.error },
      values: { side: "", claim: "", body: "", sources: raw },
    };
  }
  try {
    if (!(await setArgumentSources(session.user.id, id, sources.sources))) {
      return { error: "notFound" };
    }
  } catch (error) {
    console.error("Could not save sources", error);
    return { error: "unexpected" };
  }
  refresh();
  return { done: true };
}

export async function deleteArgumentAction(
  _previous: ArgumentState,
  formData: FormData,
): Promise<ArgumentState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const id = readId(formData, "id");
  if (id === undefined) return { error: "notFound" };
  try {
    if (!(await deleteArgument(session.user.id, id))) {
      return { error: "notFound" };
    }
  } catch (error) {
    console.error("Could not delete an argument", error);
    return { error: "unexpected" };
  }
  refresh();
  return { done: true };
}
