"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { SUBTEXT_LIMITS, type SubtextField } from "@/lib/subtext";

import { type SubtextState, createSubtextAction } from "../../actions";

type Props = {
  proposalId: number;
  /** The proposal's points, to compete with a subtext already filed. */
  points: { id: number; title: string }[];
};

const fieldOrder: SubtextField[] = ["point", "pointTitle", "body", "purpose"];

const inputClass =
  "w-full rounded-md border border-current/40 bg-transparent px-3 user-invalid:border-danger aria-invalid:border-danger";

export function SubtextForm({ proposalId, points }: Props) {
  const t = useTranslations("SubtextForm");
  const [state, formAction, isPending] = useActionState<SubtextState, FormData>(
    createSubtextAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const values = state.values;
  const [point, setPoint] = useState(
    values?.point || (points.length === 0 ? "new" : ""),
  );

  const errors: Partial<Record<SubtextField, string>> = {};
  for (const field of fieldOrder) {
    const code = state.errors?.[field];
    if (code) {
      errors[field] = t(`errors.${field}.${code}` as Parameters<typeof t>[0]);
    }
  }
  if (state.error === "pointNotFound") errors.point = t("errors.pointNotFound");
  const otherError =
    state.error === "tooMany" || state.error === "unexpected"
      ? t(`errors.${state.error}`)
      : state.error && state.error !== "pointNotFound"
        ? t(`blocked.${state.error}`)
        : null;

  // After a failed attempt, take the person to the first field to fix.
  useEffect(() => {
    const first = fieldOrder.find(
      (field) =>
        state.errors?.[field] ||
        (field === "point" && state.error === "pointNotFound"),
    );
    if (!first) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }, [state]);

  const describedBy = (field: SubtextField) =>
    errors[field] ? `${field}-aide ${field}-erreur` : `${field}-aide`;
  const fieldError = (field: SubtextField) =>
    errors[field] && (
      <p id={`${field}-erreur`} className="text-danger font-medium">
        {errors[field]}
      </p>
    );

  return (
    <form
      ref={formRef}
      action={formAction}
      aria-describedby="amendement-obligatoire"
      className="flex flex-col gap-8"
    >
      <input type="hidden" name="proposal" value={proposalId} />
      <p id="amendement-obligatoire" className="text-muted">
        {t("required")}
      </p>

      {(Object.keys(errors).length > 0 || otherError) && (
        <p role="alert" className="text-danger font-medium">
          {otherError ?? t("errors.summary")}
        </p>
      )}

      <fieldset
        aria-describedby={describedBy("point")}
        className="flex flex-col gap-2"
      >
        <legend className="mb-2 font-medium">{t("point.legend")}</legend>
        <p id="point-aide" className="text-muted text-sm text-pretty">
          {t("point.hint")}
        </p>
        {[
          ...points.map(({ id, title }) => [String(id), title]),
          ["new", t("point.new")],
        ].map(([value, label]) => (
          <div key={value} className="flex items-center gap-3">
            <input
              id={`point-${value}`}
              name="point"
              type="radio"
              value={value}
              required
              checked={point === value}
              onChange={() => setPoint(value!)}
              className="size-5 shrink-0 accent-current"
            />
            <label htmlFor={`point-${value}`} className="py-2.5">
              {label}
            </label>
          </div>
        ))}
        {fieldError("point")}
      </fieldset>

      {point === "new" && (
        <div className="flex flex-col gap-2">
          <label htmlFor="titre-point" className="font-medium">
            {t("pointTitle.label")}
          </label>
          <p id="pointTitle-aide" className="text-muted text-sm">
            {t("pointTitle.hint")}
          </p>
          <input
            id="titre-point"
            name="pointTitle"
            type="text"
            required
            minLength={SUBTEXT_LIMITS.pointTitle.min}
            maxLength={SUBTEXT_LIMITS.pointTitle.max}
            defaultValue={values?.pointTitle}
            autoComplete="off"
            enterKeyHint="next"
            aria-invalid={errors.pointTitle ? true : undefined}
            aria-describedby={describedBy("pointTitle")}
            className={`${inputClass} min-h-11`}
          />
          {fieldError("pointTitle")}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="texte-amendement" className="font-medium">
          {t("body.label")}
        </label>
        <p id="body-aide" className="text-muted text-sm">
          {t("body.hint")}
        </p>
        <textarea
          id="texte-amendement"
          name="body"
          required
          rows={4}
          minLength={SUBTEXT_LIMITS.body.min}
          maxLength={SUBTEXT_LIMITS.body.max}
          defaultValue={values?.body}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={describedBy("body")}
          className={`${inputClass} field-sizing-content max-h-[20lh] min-h-[5lh] py-2`}
        />
        {fieldError("body")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="pourquoi" className="font-medium">
          {t("purpose.label")}
        </label>
        <p id="purpose-aide" className="text-muted text-sm">
          {t("purpose.hint")}
        </p>
        <textarea
          id="pourquoi"
          name="purpose"
          required
          rows={3}
          minLength={SUBTEXT_LIMITS.purpose.min}
          maxLength={SUBTEXT_LIMITS.purpose.max}
          defaultValue={values?.purpose}
          aria-invalid={errors.purpose ? true : undefined}
          aria-describedby={describedBy("purpose")}
          className={`${inputClass} field-sizing-content max-h-[12lh] min-h-[4lh] py-2`}
        />
        {fieldError("purpose")}
      </div>

      <p className="text-muted text-sm text-pretty">{t("licence")}</p>

      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("submit")}
      </Button>
    </form>
  );
}
