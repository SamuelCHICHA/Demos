"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { COMMENT_LIMITS, type CommentTarget } from "@/lib/comments";

import {
  addCommentAction,
  type CommentState,
  deleteCommentAction,
  upvoteCommentAction,
} from "../actions";

/** The message of an error code, from the comment texts. */
function useErrorText() {
  const t = useTranslations("Comments");
  return (error: NonNullable<CommentState["error"]>) =>
    ["signedOut", "phone", "closed", "notFound"].includes(error)
      ? t(`blocked.${error}` as Parameters<typeof t>[0])
      : t(`errors.${error}` as Parameters<typeof t>[0]);
}

const inputClass =
  "w-full rounded-md border border-current/40 bg-transparent px-3 py-2 user-invalid:border-danger aria-invalid:border-danger";

/** Writes a comment, or a reply to the comment `parentId`. */
export function CommentForm({
  target,
  parentId,
}: {
  target: CommentTarget;
  parentId?: number;
}) {
  const t = useTranslations("Comments");
  const errorText = useErrorText();
  const id = useId();
  const [state, formAction, isPending] = useActionState<CommentState, FormData>(
    addCommentAction,
    {},
  );

  const describedBy = state.error ? `${id}-aide ${id}-erreur` : `${id}-aide`;

  return (
    // React empties the form once published; after an error, the text
    // comes back through defaultValue.
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="proposal" value={target.proposalId} />
      {target.subtextId !== undefined && (
        <input type="hidden" name="subtext" value={target.subtextId} />
      )}
      {parentId !== undefined && (
        <input type="hidden" name="parent" value={parentId} />
      )}
      <label htmlFor={id} className="font-medium">
        {parentId === undefined ? t("label") : t("replyLabel")}
      </label>
      <p id={`${id}-aide`} className="text-muted text-sm">
        {t("hint")}
      </p>
      <textarea
        id={id}
        name="body"
        required
        rows={3}
        minLength={COMMENT_LIMITS.min}
        maxLength={COMMENT_LIMITS.max}
        defaultValue={state.body}
        aria-invalid={state.error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputClass} field-sizing-content max-h-[16lh] min-h-[3lh]`}
      />
      <p id={`${id}-erreur`} role="alert" className="text-danger font-medium">
        {state.error && errorText(state.error)}
      </p>
      <p role="status" className="sr-only">
        {state.done && t("posted")}
      </p>
      <Button type="submit" isDisabled={isPending} className="self-start">
        {parentId === undefined ? t("submit") : t("replySubmit")}
      </Button>
    </form>
  );
}

/** Marks a comment as helpful, or removes the mark. */
export function UpvoteButton({
  commentId,
  count,
  upvoted,
}: {
  commentId: number;
  count: number;
  upvoted: boolean;
}) {
  const t = useTranslations("Comments");
  const errorText = useErrorText();
  const [state, formAction, isPending] = useActionState<CommentState, FormData>(
    upvoteCommentAction,
    {},
  );

  return (
    <form action={formAction} className="flex items-center gap-3">
      <input type="hidden" name="id" value={commentId} />
      <input type="hidden" name="remove" value={String(upvoted)} />
      <button
        type="submit"
        aria-pressed={upvoted}
        aria-label={t("helpfulLabel", { count })}
        disabled={isPending}
        className="min-h-11 rounded-md border border-current/40 px-3 text-sm font-medium aria-pressed:border-current aria-pressed:bg-current/10"
      >
        {t("helpful")}
        {count > 0 && <span aria-hidden> · {count}</span>}
      </button>
      {state.error && (
        <p role="alert" className="text-danger text-sm font-medium">
          {errorText(state.error)}
        </p>
      )}
    </form>
  );
}

/** Deletes one of the person's own comments, after a confirmation. */
export function DeleteComment({ commentId }: { commentId: number }) {
  const t = useTranslations("Comments");
  const errorText = useErrorText();
  const [state, formAction, isPending] = useActionState<CommentState, FormData>(
    deleteCommentAction,
    {},
  );

  return (
    <details className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
        {t("delete")}
      </summary>
      <form action={formAction} className="flex flex-col gap-2 pt-2">
        <input type="hidden" name="id" value={commentId} />
        <p>{t("deleteConfirm")}</p>
        <Button
          type="submit"
          variant="secondary"
          isDisabled={isPending}
          className="self-start"
        >
          {t("deleteYes")}
        </Button>
        {state.error && (
          <p role="alert" className="text-danger font-medium">
            {errorText(state.error)}
          </p>
        )}
      </form>
    </details>
  );
}
