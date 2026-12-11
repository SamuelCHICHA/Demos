"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { Button } from "@/components/ui/button";

import { verifyReceiptAction, type VerifyState } from "./actions";

/** Checks that a verification code was counted. */
export function VerifyForm({ proposalId }: { proposalId: number }) {
  const t = useTranslations("Results");
  const id = useId();
  const [state, formAction, isPending] = useActionState<VerifyState, FormData>(
    verifyReceiptAction,
    {},
  );
  const error =
    state.error === "invalid"
      ? t("verifyInvalid")
      : state.error === "tooMany"
        ? t("verifyTooMany")
        : state.error === "unexpected"
          ? t("verifyUnexpected")
          : null;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="proposalId" value={proposalId} />
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-code`} className="font-medium">
          {t("verifyLabel")}
        </label>
        <p id={`${id}-aide`} className="text-muted text-sm">
          {t("verifyHint")}
        </p>
        <input
          id={`${id}-code`}
          name="code"
          type="text"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-aide${error ? ` ${id}-erreur` : ""}`}
          className="min-h-11 w-full max-w-xs rounded-md border border-current/40 bg-transparent px-3 font-mono text-lg tracking-wider uppercase"
        />
      </div>
      <p
        id={`${id}-erreur`}
        role="alert"
        className="text-danger font-medium empty:hidden"
      >
        {error}
      </p>
      <Button
        type="submit"
        variant="secondary"
        isDisabled={isPending}
        className="self-start"
      >
        {t("verifySubmit")}
      </Button>
      <p role="status" className="font-medium empty:hidden">
        {state.found === "final"
          ? t("verifyFinal")
          : state.found === "subtext"
            ? t("verifySubtext")
            : state.found === "missing"
              ? t("verifyMissing")
              : null}
      </p>
    </form>
  );
}
