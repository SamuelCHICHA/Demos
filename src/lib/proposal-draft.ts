import {
  PROPOSAL_CATEGORIES,
  type ProposalCategory,
} from "./proposal-categories";

/** Length limits, in characters, after trimming. */
export const DRAFT_LIMITS = {
  title: { min: 10, max: 120 },
  purpose: { min: 30, max: 600 },
  body: { min: 100, max: 20_000 },
  durationDays: { min: 7, max: 90 },
} as const;

export const DEFAULT_DURATION_DAYS = 30;

export type DraftInput = {
  title: string;
  purpose: string;
  body: string;
  /** The area's level and code, as "commune:75056". */
  area: string;
  category: ProposalCategory;
  durationDays: number;
};

export type DraftField = keyof DraftInput;
export type DraftFieldError = "missing" | "tooShort" | "tooLong" | "invalid";
export type DraftErrors = Partial<Record<DraftField, DraftFieldError>>;

/** The raw form values, kept so the form can show them again. */
export type DraftValues = Record<DraftField, string>;

const fields: DraftField[] = [
  "title",
  "purpose",
  "body",
  "area",
  "category",
  "durationDays",
];

export function readDraftValues(formData: FormData): DraftValues {
  return Object.fromEntries(
    fields.map((field) => [field, String(formData.get(field) ?? "")]),
  ) as DraftValues;
}

/** One line of text, with runs of spaces collapsed. */
export function cleanLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/** Several paragraphs: unified line endings, no spaces at either end. */
export function cleanText(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function checkLength(
  value: string,
  { min, max }: { min: number; max: number },
): DraftFieldError | undefined {
  if (value.length === 0) return "missing";
  if (value.length < min) return "tooShort";
  if (value.length > max) return "tooLong";
}

/**
 * Checks a draft sent by the form. Whether the area is one of the author's
 * is checked against the database separately.
 */
export function validateDraft(
  values: DraftValues,
): { ok: true; draft: DraftInput } | { ok: false; errors: DraftErrors } {
  const title = cleanLine(values.title);
  const purpose = cleanText(values.purpose);
  const body = cleanText(values.body);
  const area = values.area.trim();
  const category = values.category.trim();
  const duration = values.durationDays.trim();
  const durationDays = /^\d{1,3}$/.test(duration) ? Number(duration) : NaN;

  const errors: DraftErrors = {
    title: checkLength(title, DRAFT_LIMITS.title),
    purpose: checkLength(purpose, DRAFT_LIMITS.purpose),
    body: checkLength(body, DRAFT_LIMITS.body),
    area: !area
      ? "missing"
      : /^[a-z]+:[\w-]+$/.test(area)
        ? undefined
        : "invalid",
    category: !category
      ? "missing"
      : (PROPOSAL_CATEGORIES as readonly string[]).includes(category)
        ? undefined
        : "invalid",
    durationDays: !duration
      ? "missing"
      : Number.isNaN(durationDays)
        ? "invalid"
        : durationDays < DRAFT_LIMITS.durationDays.min
          ? "tooShort"
          : durationDays > DRAFT_LIMITS.durationDays.max
            ? "tooLong"
            : undefined,
  };
  for (const field of fields) if (!errors[field]) delete errors[field];
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    draft: {
      title,
      purpose,
      body,
      area,
      category: category as ProposalCategory,
      durationDays,
    },
  };
}
