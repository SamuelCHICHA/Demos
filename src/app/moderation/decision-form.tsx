"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { MODERATION_LIMITS, type TargetRef } from "@/lib/moderation";

import { decideAction, type DecisionState } from "./actions";

/** Remove or keep reported content, citing a rule and a public reason. */
export function DecisionForm({
  target,
  rules,
  suggestedRule,
}: {
  target: TargetRef;
  rules: { number: number; title: string }[];
  /** The rule most reports cite. */
  suggestedRule: number;
}) {
  const t = useTranslations("Moderation");
  const id = useId();
  const [state, formAction, isPending] = useActionState<
    DecisionState,
    FormData
  >(decideAction, {});
  const error = state.error ? t(`decisionErrors.${state.error}`) : null;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="kind" value={target.kind} />
      <input type="hidden" name="id" value={target.id} />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t("decision")}</legend>
        {(["removed", "kept"] as const).map((decision) => (
          <div key={decision} className="flex items-center gap-3">
            <input
              id={`${id}-${decision}`}
              name="decision"
              type="radio"
              value={decision}
              required
              className="size-5 shrink-0 accent-current"
            />
            <label htmlFor={`${id}-${decision}`} className="py-2.5">
              {t(`decisions.${decision}`)}
            </label>
          </div>
        ))}
      </fieldset>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-rule`} className="font-medium">
          {t("decisionRule")}
        </label>
        <select
          id={`${id}-rule`}
          name="rule"
          required
          defaultValue={suggestedRule}
          className="min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3"
        >
          {rules.map((rule) => (
            <option key={rule.number} value={rule.number}>
              {rule.number}. {rule.title}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-reason`} className="font-medium">
          {t("decisionReason")}
        </label>
        <p id={`${id}-reason-aide`} className="text-muted text-sm">
          {t("decisionReasonHint")}
        </p>
        <textarea
          id={`${id}-reason`}
          name="reason"
          rows={3}
          required
          minLength={MODERATION_LIMITS.reasonMin}
          maxLength={MODERATION_LIMITS.reasonMax}
          aria-describedby={`${id}-reason-aide`}
          className="w-full rounded-md border border-current/40 bg-transparent px-3 py-2"
        />
      </div>
      <p role="alert" className="text-danger font-medium empty:hidden">
        {error}
      </p>
      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("decisionSubmit")}
      </Button>
    </form>
  );
}
