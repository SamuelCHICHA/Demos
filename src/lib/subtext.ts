import { checkLength, cleanLine, cleanText } from "./proposal-draft";

/** Length limits, in characters, after trimming. */
export const SUBTEXT_LIMITS = {
  pointTitle: { min: 10, max: 120 },
  body: { min: 20, max: 5_000 },
  purpose: { min: 30, max: 600 },
} as const;

export type SubtextInput = {
  /** An existing point of the proposal, or a new one with this title. */
  point: { id: number } | { title: string };
  body: string;
  purpose: string;
};

export type SubtextField = "point" | "pointTitle" | "body" | "purpose";
export type SubtextFieldError = "missing" | "tooShort" | "tooLong" | "invalid";
export type SubtextErrors = Partial<Record<SubtextField, SubtextFieldError>>;

/** The raw form values, kept so the form can show them again. */
export type SubtextValues = Record<SubtextField, string>;

const fields: SubtextField[] = ["point", "pointTitle", "body", "purpose"];

export function readSubtextValues(formData: FormData): SubtextValues {
  return Object.fromEntries(
    fields.map((field) => [field, String(formData.get(field) ?? "")]),
  ) as SubtextValues;
}

/**
 * Checks a subtext sent by the form. `point` is "new" or the id of a point;
 * whether that point belongs to the proposal is checked against the
 * database separately.
 */
export function validateSubtext(
  values: SubtextValues,
): { ok: true; subtext: SubtextInput } | { ok: false; errors: SubtextErrors } {
  const point = values.point.trim();
  const isNew = point === "new";
  const pointTitle = cleanLine(values.pointTitle);
  const body = cleanText(values.body);
  const purpose = cleanText(values.purpose);

  const errors: SubtextErrors = {
    point: !point
      ? "missing"
      : isNew || /^\d{1,9}$/.test(point)
        ? undefined
        : "invalid",
    pointTitle: isNew
      ? checkLength(pointTitle, SUBTEXT_LIMITS.pointTitle)
      : undefined,
    body: checkLength(body, SUBTEXT_LIMITS.body),
    purpose: checkLength(purpose, SUBTEXT_LIMITS.purpose),
  };
  for (const field of fields) if (!errors[field]) delete errors[field];
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    subtext: {
      point: isNew ? { title: pointTitle } : { id: Number(point) },
      body,
      purpose,
    },
  };
}
