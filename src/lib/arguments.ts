import { checkLength, cleanLine, cleanText } from "./proposal-draft";

export const ARGUMENT_SIDES = ["pro", "con"] as const;
export type ArgumentSide = (typeof ARGUMENT_SIDES)[number];

/** Length limits, in characters, after trimming. */
export const ARGUMENT_LIMITS = {
  claim: { min: 10, max: 160 },
  body: { min: 30, max: 1_500 },
  /** At most this many sources, each a link of at most this length. */
  sources: 5,
  sourceLength: 500,
} as const;

export type ArgumentInput = {
  side: ArgumentSide;
  claim: string;
  body: string;
  sources: string[];
};

export type ArgumentField = "side" | "claim" | "body" | "sources";
export type ArgumentFieldError =
  "missing" | "tooShort" | "tooLong" | "invalid" | "tooMany";
export type ArgumentErrors = Partial<Record<ArgumentField, ArgumentFieldError>>;

/** The raw form values, kept so the form can show them again. */
export type ArgumentValues = Record<ArgumentField, string>;

const fields: ArgumentField[] = ["side", "claim", "body", "sources"];

export function readArgumentValues(formData: FormData): ArgumentValues {
  return Object.fromEntries(
    fields.map((field) => [field, String(formData.get(field) ?? "")]),
  ) as ArgumentValues;
}

/**
 * Sources typed one per line. Each must be an http or https link; blank
 * lines and repeats are dropped.
 */
export function parseSources(
  value: string,
): { ok: true; sources: string[] } | { ok: false; error: ArgumentFieldError } {
  const lines = [
    ...new Set(
      value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
  if (lines.length > ARGUMENT_LIMITS.sources) {
    return { ok: false, error: "tooMany" };
  }
  const sources: string[] = [];
  for (const line of lines) {
    if (line.length > ARGUMENT_LIMITS.sourceLength) {
      return { ok: false, error: "tooLong" };
    }
    let url: URL;
    try {
      url = new URL(line);
    } catch {
      return { ok: false, error: "invalid" };
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { ok: false, error: "invalid" };
    }
    sources.push(url.href);
  }
  return { ok: true, sources };
}

/** Checks an argument sent by the form. */
export function validateArgument(
  values: ArgumentValues,
):
  | { ok: true; argument: ArgumentInput }
  | { ok: false; errors: ArgumentErrors } {
  const side = values.side.trim();
  const claim = cleanLine(values.claim);
  const body = cleanText(values.body);
  const sources = parseSources(values.sources);

  const errors: ArgumentErrors = {
    side: !side
      ? "missing"
      : (ARGUMENT_SIDES as readonly string[]).includes(side)
        ? undefined
        : "invalid",
    claim: checkLength(claim, ARGUMENT_LIMITS.claim),
    body: checkLength(body, ARGUMENT_LIMITS.body),
    sources: sources.ok ? undefined : sources.error,
  };
  for (const field of fields) if (!errors[field]) delete errors[field];
  if (Object.keys(errors).length > 0 || !sources.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    argument: {
      side: side as ArgumentSide,
      claim,
      body,
      sources: sources.sources,
    },
  };
}
