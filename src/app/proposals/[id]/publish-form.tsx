"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { type PublishState, publishDraftAction } from "../actions";

export function PublishForm({ id, days }: { id: number; days: number }) {
  const t = useTranslations("ProposalPage.publish");
  const [state, formAction, isPending] = useActionState<PublishState, FormData>(
    publishDraftAction,
    {},
  );

  return (
    <form
      action={formAction}
      aria-labelledby="titre-publier"
      className="flex flex-col gap-4 rounded-md border border-current/30 p-4"
    >
      <h2 id="titre-publier" className="text-xl font-semibold">
        {t("title")}
      </h2>
      <p className="text-pretty">{t("intro", { days })}</p>
      <input type="hidden" name="id" value={id} />
      <div className="flex items-start gap-3">
        <input
          id="confirmer"
          name="confirm"
          type="checkbox"
          required
          aria-invalid={state.error === "notConfirmed" ? true : undefined}
          aria-describedby={state.error ? "publier-erreur" : undefined}
          className="mt-1 size-5 shrink-0 accent-current"
        />
        <label htmlFor="confirmer">{t("confirm")}</label>
      </div>
      {state.error && (
        <p id="publier-erreur" role="alert" className="text-danger font-medium">
          {t(`errors.${state.error}`)}
        </p>
      )}
      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("submit")}
      </Button>
    </form>
  );
}
