"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { type CancelState, cancelDebateAction } from "./actions";

/** Cancels a debate that hasn't started, after a confirmation. */
export function CancelDebate({ debateId }: { debateId: number }) {
  const t = useTranslations("Debates");
  const [state, formAction, isPending] = useActionState<CancelState, FormData>(
    cancelDebateAction,
    {},
  );
  return (
    <details className="self-start">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
        {t("cancel")}
      </summary>
      <form action={formAction} className="flex flex-col gap-2 pt-2">
        <input type="hidden" name="debate" value={debateId} />
        <p className="text-pretty">{t("cancelConfirm")}</p>
        <Button
          type="submit"
          variant="secondary"
          isDisabled={isPending}
          className="self-start"
        >
          {t("cancelYes")}
        </Button>
        {state.error && (
          <p role="alert" className="text-danger font-medium">
            {t(
              state.error === "notFound"
                ? "blocked.notFound"
                : "errors.unexpected",
            )}
          </p>
        )}
      </form>
    </details>
  );
}
