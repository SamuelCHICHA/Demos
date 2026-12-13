"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { MODERATION_LIMITS, type TargetRef } from "@/lib/moderation";

import { reportAction, type ReportState } from "./actions";

/** Which rule the content breaks, and what the reporter adds. */
export function ReportForm({
  target,
  rules,
  backHref,
}: {
  target: TargetRef;
  rules: { number: number; title: string }[];
  backHref: string;
}) {
  const t = useTranslations("Moderation");
  const id = useId();
  const [state, formAction, isPending] = useActionState<ReportState, FormData>(
    reportAction,
    {},
  );

  if (state.sent) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <p className="font-medium">{t("reportSent")}</p>
        <Link
          href={backHref}
          className="self-start font-medium underline underline-offset-4"
        >
          {t("backToContent")}
        </Link>
      </div>
    );
  }

  const error = state.error ? t(`reportErrors.${state.error}`) : null;
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="kind" value={target.kind} />
      <input type="hidden" name="id" value={target.id} />
      <fieldset
        aria-describedby={`${id}-source`}
        className="flex flex-col gap-1"
      >
        <legend className="mb-1 font-medium">{t("reportRule")}</legend>
        {rules.map((rule) => (
          <div key={rule.number} className="flex items-center gap-3">
            <input
              id={`${id}-${rule.number}`}
              name="rule"
              type="radio"
              value={rule.number}
              required
              className="size-5 shrink-0 accent-current"
            />
            <label htmlFor={`${id}-${rule.number}`} className="py-2.5">
              {rule.number}. {rule.title}
            </label>
          </div>
        ))}
        <p id={`${id}-source`} className="text-muted text-sm text-pretty">
          {t("sourceRuleNote")}{" "}
          <Link href="/rules" className="underline underline-offset-4">
            {t("rulesLink")}
          </Link>
        </p>
      </fieldset>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-details`} className="font-medium">
          {t("reportDetails")}
        </label>
        <p id={`${id}-details-aide`} className="text-muted text-sm">
          {t("reportDetailsHint")}
        </p>
        <textarea
          id={`${id}-details`}
          name="details"
          rows={3}
          maxLength={MODERATION_LIMITS.details}
          aria-describedby={`${id}-details-aide`}
          className="w-full rounded-md border border-current/40 bg-transparent px-3 py-2"
        />
      </div>
      <p
        id={`${id}-erreur`}
        role="alert"
        className="text-danger font-medium empty:hidden"
      >
        {error}
      </p>
      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("reportSubmit")}
      </Button>
    </form>
  );
}
