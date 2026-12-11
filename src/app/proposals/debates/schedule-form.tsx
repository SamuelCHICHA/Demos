"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { DEBATE_LIMITS, type DebateField } from "@/lib/debates";

import { scheduleDebateAction, type ScheduleState } from "./actions";

const fieldOrder: DebateField[] = ["topic", "startsAt", "duration"];

const inputClass =
  "min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3 user-invalid:border-danger aria-invalid:border-danger";

/** Schedules a live debate on a proposal. */
export function ScheduleForm({
  proposalId,
  earliest,
  latest,
}: {
  proposalId: number;
  /** The earliest and latest start, as `datetime-local` values in Paris. */
  earliest: string;
  latest: string;
}) {
  const t = useTranslations("DebateForm");
  const [state, formAction, isPending] = useActionState<
    ScheduleState,
    FormData
  >(scheduleDebateAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  const values = state.values;

  const errors: Partial<Record<DebateField, string>> = {};
  for (const field of fieldOrder) {
    const code = state.errors?.[field];
    if (code) {
      errors[field] = t(`errors.${field}.${code}` as Parameters<typeof t>[0]);
    }
  }
  const otherError =
    state.error === "tooManyToday" || state.error === "unexpected"
      ? t(`errors.${state.error}`)
      : state.error
        ? t(`blocked.${state.error}`)
        : null;

  // After a failed attempt, take the person to the first field to fix.
  useEffect(() => {
    const first = fieldOrder.find((field) => state.errors?.[field]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
  }, [state]);

  const describedBy = (field: DebateField, hint = true) =>
    [hint && `${field}-aide`, errors[field] && `${field}-erreur`]
      .filter(Boolean)
      .join(" ") || undefined;
  const fieldError = (field: DebateField) =>
    errors[field] && (
      <p id={`${field}-erreur`} className="text-danger font-medium">
        {errors[field]}
      </p>
    );

  return (
    <form
      ref={formRef}
      action={formAction}
      aria-describedby="debat-obligatoire"
      className="flex flex-col gap-8"
    >
      <input type="hidden" name="proposal" value={proposalId} />
      <p id="debat-obligatoire" className="text-muted">
        {t("required")}
      </p>
      <p role="alert" className="text-danger font-medium empty:hidden">
        {Object.keys(errors).length > 0 ? t("errors.summary") : otherError}
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor="topic" className="font-medium">
          {t("topic.label")}
        </label>
        <p id="topic-aide" className="text-muted text-sm text-pretty">
          {t("topic.hint")}
        </p>
        <input
          id="topic"
          name="topic"
          type="text"
          required
          minLength={DEBATE_LIMITS.topic.min}
          maxLength={DEBATE_LIMITS.topic.max}
          defaultValue={values?.topic}
          autoComplete="off"
          aria-invalid={errors.topic ? true : undefined}
          aria-describedby={describedBy("topic")}
          className={inputClass}
        />
        {fieldError("topic")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="startsAt" className="font-medium">
          {t("startsAt.label")}
        </label>
        <p id="startsAt-aide" className="text-muted text-sm text-pretty">
          {t("startsAt.hint")}
        </p>
        <input
          id="startsAt"
          name="startsAt"
          type="datetime-local"
          required
          min={earliest}
          max={latest}
          defaultValue={values?.startsAt}
          aria-invalid={errors.startsAt ? true : undefined}
          aria-describedby={describedBy("startsAt")}
          className={`${inputClass} sm:max-w-xs`}
        />
        {fieldError("startsAt")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="duration" className="font-medium">
          {t("duration.label")}
        </label>
        <select
          id="duration"
          name="duration"
          required
          defaultValue={values?.duration || "60"}
          aria-invalid={errors.duration ? true : undefined}
          aria-describedby={describedBy("duration", false)}
          className={`${inputClass} sm:max-w-xs`}
        >
          {DEBATE_LIMITS.durations.map((minutes) => (
            <option key={minutes} value={minutes}>
              {t("duration.option", { minutes })}
            </option>
          ))}
        </select>
        {fieldError("duration")}
      </div>

      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("submit")}
      </Button>
    </form>
  );
}
