"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  ARGUMENT_LIMITS,
  ARGUMENT_SIDES,
  type ArgumentField,
} from "@/lib/arguments";
import type { CommentTarget } from "@/lib/comments";

import {
  addArgumentAction,
  type ArgumentState,
  deleteArgumentAction,
  setSourcesAction,
  upvoteArgumentAction,
} from "../actions";

const inputClass =
  "w-full rounded-md border border-current/40 bg-transparent px-3 user-invalid:border-danger aria-invalid:border-danger";

const fieldOrder: ArgumentField[] = ["side", "claim", "body", "sources"];

/** The message of an error that isn't about one field. */
function useOtherError() {
  const t = useTranslations("Arguments");
  return (error: ArgumentState["error"]) =>
    !error
      ? null
      : ["signedOut", "phone", "closed", "notFound"].includes(error)
        ? t(`blocked.${error}` as Parameters<typeof t>[0])
        : t(`errors.${error}` as Parameters<typeof t>[0]);
}

/** Adds an argument for or against the target. */
export function ArgumentForm({ target }: { target: CommentTarget }) {
  const t = useTranslations("Arguments");
  const otherError = useOtherError();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState<
    ArgumentState,
    FormData
  >(addArgumentAction, {});
  const values = state.values;

  const errors: Partial<Record<ArgumentField, string>> = {};
  for (const field of fieldOrder) {
    const code = state.errors?.[field];
    if (code) {
      errors[field] = t(`errors.${field}.${code}` as Parameters<typeof t>[0]);
    }
  }

  // After a failed attempt, take the person to the first field to fix.
  useEffect(() => {
    const first = fieldOrder.find((field) => state.errors?.[field]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
  }, [state]);

  const describedBy = (field: ArgumentField) =>
    errors[field]
      ? `${id}-${field}-aide ${id}-${field}-erreur`
      : `${id}-${field}-aide`;
  const fieldError = (field: ArgumentField) =>
    errors[field] && (
      <p id={`${id}-${field}-erreur`} className="text-danger font-medium">
        {errors[field]}
      </p>
    );
  const summary =
    Object.keys(errors).length > 0
      ? t("errors.summary")
      : otherError(state.error);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="proposal" value={target.proposalId} />
      {target.subtextId !== undefined && (
        <input type="hidden" name="subtext" value={target.subtextId} />
      )}
      <p role="alert" className="text-danger font-medium empty:hidden">
        {summary}
      </p>
      <p role="status" className="sr-only">
        {state.done && t("posted")}
      </p>

      <fieldset
        aria-describedby={errors.side ? `${id}-side-erreur` : undefined}
        className="flex flex-col gap-1"
      >
        <legend className="mb-1 font-medium">{t("form.side")}</legend>
        <div className="flex gap-6">
          {ARGUMENT_SIDES.map((side) => (
            <div key={side} className="flex items-center gap-3">
              <input
                id={`${id}-${side}`}
                name="side"
                type="radio"
                value={side}
                required
                defaultChecked={values?.side === side}
                className="size-5 shrink-0 accent-current"
              />
              <label htmlFor={`${id}-${side}`} className="py-2.5">
                {t(`side.${side}`)}
              </label>
            </div>
          ))}
        </div>
        {fieldError("side")}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-claim`} className="font-medium">
          {t("form.claim.label")}
        </label>
        <p id={`${id}-claim-aide`} className="text-muted text-sm">
          {t("form.claim.hint")}
        </p>
        <input
          id={`${id}-claim`}
          name="claim"
          type="text"
          required
          minLength={ARGUMENT_LIMITS.claim.min}
          maxLength={ARGUMENT_LIMITS.claim.max}
          defaultValue={values?.claim}
          autoComplete="off"
          aria-invalid={errors.claim ? true : undefined}
          aria-describedby={describedBy("claim")}
          className={`${inputClass} min-h-11`}
        />
        {fieldError("claim")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-body`} className="font-medium">
          {t("form.body.label")}
        </label>
        <p id={`${id}-body-aide`} className="text-muted text-sm">
          {t("form.body.hint")}
        </p>
        <textarea
          id={`${id}-body`}
          name="body"
          required
          rows={3}
          minLength={ARGUMENT_LIMITS.body.min}
          maxLength={ARGUMENT_LIMITS.body.max}
          defaultValue={values?.body}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={describedBy("body")}
          className={`${inputClass} field-sizing-content max-h-[16lh] min-h-[3lh] py-2`}
        />
        {fieldError("body")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-sources`} className="font-medium">
          {t("form.sources.label")}
        </label>
        <p id={`${id}-sources-aide`} className="text-muted text-sm text-pretty">
          {t("form.sources.hint")}
        </p>
        <textarea
          id={`${id}-sources`}
          name="sources"
          rows={2}
          defaultValue={values?.sources}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={errors.sources ? true : undefined}
          aria-describedby={describedBy("sources")}
          className={`${inputClass} field-sizing-content max-h-[8lh] min-h-[2lh] py-2`}
        />
        {fieldError("sources")}
      </div>

      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("form.submit")}
      </Button>
    </form>
  );
}

/** Marks an argument as convincing, or removes the mark. */
export function ConvincingButton({
  argumentId,
  count,
  upvoted,
}: {
  argumentId: number;
  count: number;
  upvoted: boolean;
}) {
  const t = useTranslations("Arguments");
  const otherError = useOtherError();
  const [state, formAction, isPending] = useActionState<
    ArgumentState,
    FormData
  >(upvoteArgumentAction, {});

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={argumentId} />
      <input type="hidden" name="remove" value={String(upvoted)} />
      <button
        type="submit"
        aria-pressed={upvoted}
        aria-label={t("convincingLabel", { count })}
        disabled={isPending}
        className="min-h-11 rounded-md border border-current/40 px-3 text-sm font-medium aria-pressed:border-current aria-pressed:bg-current/10"
      >
        {t("convincing")}
        {count > 0 && <span aria-hidden> · {count}</span>}
      </button>
      {state.error && (
        <p role="alert" className="text-danger text-sm font-medium">
          {otherError(state.error)}
        </p>
      )}
    </form>
  );
}

/** Lets the author add or change the sources of their argument. */
export function SourcesForm({
  argumentId,
  sources,
}: {
  argumentId: number;
  sources: string[];
}) {
  const t = useTranslations("Arguments");
  const otherError = useOtherError();
  const id = useId();
  const [state, formAction, isPending] = useActionState<
    ArgumentState,
    FormData
  >(setSourcesAction, {});
  const error = state.errors?.sources
    ? t(`errors.sources.${state.errors.sources}` as Parameters<typeof t>[0])
    : otherError(state.error);

  return (
    <details className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
        {t("editSources")}
      </summary>
      <form action={formAction} className="flex flex-col gap-2 pt-2">
        <input type="hidden" name="id" value={argumentId} />
        <label htmlFor={id} className="font-medium">
          {t("sourcesLabel")}
        </label>
        <textarea
          id={id}
          name="sources"
          rows={2}
          defaultValue={state.values?.sources ?? sources.join("\n")}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erreur` : undefined}
          className={`${inputClass} field-sizing-content max-h-[8lh] min-h-[2lh] py-2`}
        />
        <p
          id={`${id}-erreur`}
          role="alert"
          className="text-danger font-medium empty:hidden"
        >
          {error}
        </p>
        <p role="status" className="sr-only">
          {state.done && t("sourcesSaved")}
        </p>
        <Button
          type="submit"
          variant="secondary"
          isDisabled={isPending}
          className="self-start"
        >
          {t("saveSources")}
        </Button>
      </form>
    </details>
  );
}

/** Deletes one of the person's own arguments, after a confirmation. */
export function DeleteArgument({ argumentId }: { argumentId: number }) {
  const t = useTranslations("Arguments");
  const otherError = useOtherError();
  const [state, formAction, isPending] = useActionState<
    ArgumentState,
    FormData
  >(deleteArgumentAction, {});

  return (
    <details className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
        {t("delete")}
      </summary>
      <form action={formAction} className="flex flex-col gap-2 pt-2">
        <input type="hidden" name="id" value={argumentId} />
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
            {otherError(state.error)}
          </p>
        )}
      </form>
    </details>
  );
}
