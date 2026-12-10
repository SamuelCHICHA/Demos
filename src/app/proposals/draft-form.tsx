"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import type { areaLevel } from "@/db/schema";
import { PROPOSAL_CATEGORIES } from "@/lib/proposal-categories";
import {
  DEFAULT_DURATION_DAYS,
  DRAFT_LIMITS,
  type DraftField,
  type DraftValues,
} from "@/lib/proposal-draft";

import { type DraftState, saveDraftAction } from "./actions";

export type AreaChoice = {
  key: string;
  name: string;
  level: (typeof areaLevel.enumValues)[number];
};

type Props = {
  /** The author's home areas, from their commune up to the world. */
  areas: AreaChoice[];
  /** The draft being edited; a new draft when missing. */
  draft?: Omit<DraftValues, "durationDays"> & {
    id: number;
    durationDays: number;
  };
};

const fieldOrder: DraftField[] = [
  "title",
  "purpose",
  "body",
  "area",
  "category",
  "durationDays",
];

const inputClass =
  "w-full rounded-md border border-current/40 bg-transparent px-3 user-invalid:border-danger aria-invalid:border-danger";

export function DraftForm({ areas, draft }: Props) {
  const t = useTranslations("DraftForm");
  const [state, formAction, isPending] = useActionState<DraftState, FormData>(
    saveDraftAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);

  // Field errors, with an area that isn't the author's shown on the area.
  const errors: Partial<Record<DraftField, string>> = {};
  for (const field of fieldOrder) {
    const code = state.errors?.[field];
    // Each field only lists the errors it can have.
    if (code) {
      errors[field] = t(`errors.${field}.${code}` as Parameters<typeof t>[0]);
    }
  }
  if (state.error === "notYourArea") errors.area = t("errors.notYourArea");
  const otherError =
    state.error && state.error !== "notYourArea"
      ? t(`errors.${state.error}`)
      : null;

  // After a failed save, take the person to the first field to fix.
  useEffect(() => {
    const first = fieldOrder.find(
      (field) =>
        state.errors?.[field] ||
        (field === "area" && state.error === "notYourArea"),
    );
    if (!first) return;
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }, [state]);

  const values: Partial<Record<DraftField, string>> = state.values ?? {
    title: draft?.title,
    purpose: draft?.purpose,
    body: draft?.body,
    area: draft?.area,
    category: draft?.category,
    durationDays: String(draft?.durationDays ?? DEFAULT_DURATION_DAYS),
  };

  /** The hint, then the error when there is one. */
  const describedBy = (field: DraftField) =>
    errors[field] ? `${field}-aide ${field}-erreur` : `${field}-aide`;
  const fieldError = (field: DraftField) =>
    errors[field] && (
      <p id={`${field}-erreur`} className="text-danger font-medium">
        {errors[field]}
      </p>
    );

  return (
    <form
      ref={formRef}
      action={formAction}
      aria-describedby="brouillon-obligatoire"
      className="flex flex-col gap-8"
    >
      {draft && <input type="hidden" name="id" value={draft.id} />}
      <p id="brouillon-obligatoire" className="text-muted">
        {t("required")}
      </p>

      {(Object.keys(errors).length > 0 || otherError) && (
        <p role="alert" className="text-danger font-medium">
          {otherError ?? t("errors.summary")}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="titre" className="font-medium">
          {t("title.label")}
        </label>
        <p id="title-aide" className="text-muted text-sm">
          {t("title.hint")}
        </p>
        <input
          id="titre"
          name="title"
          type="text"
          required
          minLength={DRAFT_LIMITS.title.min}
          maxLength={DRAFT_LIMITS.title.max}
          defaultValue={values.title}
          autoComplete="off"
          enterKeyHint="next"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={describedBy("title")}
          className={`${inputClass} min-h-11 text-lg`}
        />
        {fieldError("title")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="objectif" className="font-medium">
          {t("purpose.label")}
        </label>
        <p id="purpose-aide" className="text-muted text-sm">
          {t("purpose.hint")}
        </p>
        <textarea
          id="objectif"
          name="purpose"
          required
          rows={3}
          minLength={DRAFT_LIMITS.purpose.min}
          maxLength={DRAFT_LIMITS.purpose.max}
          defaultValue={values.purpose}
          aria-invalid={errors.purpose ? true : undefined}
          aria-describedby={describedBy("purpose")}
          className={`${inputClass} field-sizing-content max-h-[12lh] min-h-[4lh] py-2`}
        />
        {fieldError("purpose")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="texte" className="font-medium">
          {t("body.label")}
        </label>
        <p id="body-aide" className="text-muted text-sm">
          {t("body.hint")}
        </p>
        <textarea
          id="texte"
          name="body"
          required
          rows={10}
          minLength={DRAFT_LIMITS.body.min}
          maxLength={DRAFT_LIMITS.body.max}
          defaultValue={values.body}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={describedBy("body")}
          className={`${inputClass} field-sizing-content max-h-[30lh] min-h-[10lh] py-2`}
        />
        {fieldError("body")}
      </div>

      <fieldset
        aria-describedby={describedBy("area")}
        className="flex flex-col gap-2"
      >
        <legend className="mb-2 font-medium">{t("area.legend")}</legend>
        <p id="area-aide" className="text-muted text-sm">
          {t("area.hint")}
        </p>
        {areas.map((area) => (
          <div key={area.key} className="flex items-center gap-3">
            <input
              id={`niveau-${area.key}`}
              name="area"
              type="radio"
              value={area.key}
              required
              defaultChecked={values.area === area.key}
              className="size-5 shrink-0 accent-current"
            />
            <label htmlFor={`niveau-${area.key}`} className="py-2.5">
              {area.level === "world"
                ? area.name
                : t("area.option", {
                    name: area.name,
                    level: t(`levels.${area.level}`),
                  })}
            </label>
          </div>
        ))}
        {fieldError("area")}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="theme" className="font-medium">
          {t("category.label")}
        </label>
        <select
          id="theme"
          name="category"
          required
          defaultValue={values.category ?? ""}
          aria-invalid={errors.category ? true : undefined}
          aria-describedby={errors.category ? "category-erreur" : undefined}
          className={`${inputClass} min-h-11`}
        >
          <option value="" disabled>
            {t("category.choose")}
          </option>
          {PROPOSAL_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {t(`categories.${category}`)}
            </option>
          ))}
        </select>
        {fieldError("category")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="duree" className="font-medium">
          {t("durationDays.label")}
        </label>
        <p id="durationDays-aide" className="text-muted text-sm">
          {t("durationDays.hint")}
        </p>
        <input
          id="duree"
          name="durationDays"
          type="number"
          inputMode="numeric"
          required
          min={DRAFT_LIMITS.durationDays.min}
          max={DRAFT_LIMITS.durationDays.max}
          step={1}
          defaultValue={values.durationDays}
          aria-invalid={errors.durationDays ? true : undefined}
          aria-describedby={describedBy("durationDays")}
          className={`${inputClass} min-h-11 max-w-32`}
        />
        {fieldError("durationDays")}
      </div>

      <p className="text-muted text-sm text-pretty">{t("licence")}</p>

      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("save")}
      </Button>
    </form>
  );
}
