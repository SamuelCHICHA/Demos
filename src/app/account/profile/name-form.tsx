"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { type NameState, saveNameAction } from "./actions";

export function NameForm({ name }: { name: string }) {
  const t = useTranslations("ProfilePage.name");
  const [state, formAction, isPending] = useActionState<NameState, FormData>(
    saveNameAction,
    {},
  );
  const describedBy = state.error ? "nom-aide nom-erreur" : "nom-aide";

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="nom" className="font-medium">
          {t("label")}
        </label>
        <p id="nom-aide" className="text-muted text-sm">
          {t("hint")}
        </p>
        <input
          id="nom"
          name="name"
          type="text"
          autoComplete="nickname"
          minLength={2}
          maxLength={50}
          required
          defaultValue={name}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={describedBy}
          className="min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3 text-lg"
        />
      </div>
      {state.error && (
        <p id="nom-erreur" role="alert" className="text-danger font-medium">
          {t(`errors.${state.error}`)}
        </p>
      )}
      {state.saved && <p role="status">{t("saved")}</p>}
      <Button type="submit" variant="secondary" isDisabled={isPending}>
        {t("save")}
      </Button>
    </form>
  );
}
