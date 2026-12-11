import { checkLength, cleanLine, cleanText } from "./proposal-draft";

/** Debates are scheduled in Paris time, the pilot's time zone. */
export const DEBATE_TIME_ZONE = "Europe/Paris";

export const DEBATE_LIMITS = {
  topic: { min: 10, max: 120 },
  /** Durations offered, in minutes. */
  durations: [30, 60, 90, 120, 180] as const,
  /** How many upcoming or live debates a proposal can have at once. */
  upcoming: 3,
  message: { min: 1, max: 1_000 },
  imageAlt: { min: 5, max: 300 },
  /** Largest image accepted, in bytes, before it is re-encoded. */
  imageBytes: 5 * 1024 * 1024,
} as const;

export type DebateState = "upcoming" | "live" | "ended" | "cancelled";

export function debateState(
  debate: { startsAt: Date; endsAt: Date; cancelledAt: Date | null },
  now: Date,
): DebateState {
  if (debate.cancelledAt) return "cancelled";
  if (now < debate.startsAt) return "upcoming";
  if (now < debate.endsAt) return "live";
  return "ended";
}

/** The offset of Paris from UTC at `date`, in minutes. */
function parisOffset(date: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: DEBATE_TIME_ZONE,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
  );
  return Math.round((asUtc - date.getTime()) / 60_000);
}

/**
 * Reads a `datetime-local` value ("2026-12-14T18:30") as Paris time. Returns
 * null for anything else, or for a time that doesn't exist in Paris (the
 * hour skipped when clocks go forward).
 */
export function parseParisTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number) as number[];
  const wall = Date.UTC(year!, month! - 1, day!, hour!, minute!);
  // Two passes find the offset in force at that wall time.
  let date = new Date(wall - parisOffset(new Date(wall)) * 60_000);
  date = new Date(wall - parisOffset(date) * 60_000);
  const back = new Date(date.getTime() + parisOffset(date) * 60_000);
  if (back.getTime() !== wall) return null;
  return date;
}

/** A date as a `datetime-local` value in Paris time. */
export function toParisInput(date: Date) {
  const shifted = new Date(date.getTime() + parisOffset(date) * 60_000);
  return shifted.toISOString().slice(0, 16);
}

export type DebateField = "topic" | "startsAt" | "duration";
export type DebateFieldError =
  "missing" | "tooShort" | "tooLong" | "invalid" | "past" | "afterVote";
export type DebateErrors = Partial<Record<DebateField, DebateFieldError>>;
export type DebateValues = Record<DebateField, string>;

export type DebateInput = { topic: string; startsAt: Date; endsAt: Date };

/**
 * Checks a debate to schedule. It must start in the future and end before
 * `latestEnd`, when the proposal's vote ends.
 */
export function validateDebate(
  values: DebateValues,
  { now, latestEnd }: { now: Date; latestEnd: Date },
): { ok: true; debate: DebateInput } | { ok: false; errors: DebateErrors } {
  const topic = cleanLine(values.topic);
  const startsAt = parseParisTime(values.startsAt);
  const minutes = Number(values.duration);
  const errors: DebateErrors = {};

  const topicError = checkLength(topic, DEBATE_LIMITS.topic);
  if (topicError) errors.topic = topicError;

  if (!values.startsAt.trim()) errors.startsAt = "missing";
  else if (!startsAt) errors.startsAt = "invalid";
  else if (startsAt < now) errors.startsAt = "past";

  if (!values.duration) errors.duration = "missing";
  else if (!(DEBATE_LIMITS.durations as readonly number[]).includes(minutes)) {
    errors.duration = "invalid";
  }

  const endsAt = startsAt
    ? new Date(startsAt.getTime() + minutes * 60_000)
    : null;
  if (!errors.startsAt && !errors.duration && endsAt && endsAt > latestEnd) {
    errors.startsAt = "afterVote";
  }

  if (Object.keys(errors).length > 0 || !startsAt || !endsAt) {
    return { ok: false, errors };
  }
  return { ok: true, debate: { topic, startsAt, endsAt } };
}

export type MessageField = "body" | "image" | "imageAlt";
export type MessageFieldError =
  "missing" | "tooShort" | "tooLong" | "invalid" | "tooBig" | "notImage";
export type MessageErrors = Partial<Record<MessageField, MessageFieldError>>;

/**
 * Checks a message's text, and the description of its image if it has one.
 * A message needs text, an image, or both.
 */
export function validateMessage({
  body,
  imageAlt,
  hasImage,
}: {
  body: string;
  imageAlt: string;
  hasImage: boolean;
}):
  | { ok: true; body: string; imageAlt: string | null }
  | { ok: false; errors: MessageErrors } {
  const text = cleanText(body);
  const alt = cleanLine(imageAlt);
  const errors: MessageErrors = {};
  if (text.length > DEBATE_LIMITS.message.max) errors.body = "tooLong";
  else if (!text && !hasImage) errors.body = "missing";
  if (hasImage) {
    const altError = checkLength(alt, DEBATE_LIMITS.imageAlt);
    if (altError) errors.imageAlt = altError;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, body: text, imageAlt: hasImage ? alt : null };
}

/** A message as the debate page shows it, also sent as a live event. */
export type DebateMessage = {
  id: number;
  authorName: string;
  body: string;
  image: { url: string; width: number; height: number; alt: string } | null;
  /** ISO 8601. */
  createdAt: string;
};

/** The Postgres channel that announces new debate messages. */
export const DEBATE_CHANNEL = "debate_messages";
