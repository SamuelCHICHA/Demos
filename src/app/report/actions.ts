"use server";

import { reportContent, type ReportError } from "@/db/moderation";
import { parseTarget } from "@/lib/moderation";
import { allowAttempt } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";

export type ReportState = {
  error?: ReportError | "tooMany" | "unexpected";
  sent?: boolean;
};

/** At most this many reports an hour from one person. */
const REPORTS_PER_HOUR = 20;

export async function reportAction(
  _previous: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const target = parseTarget(formData.get("kind"), formData.get("id"));
  if (!target) return { error: "notFound" };
  const rule = Number(formData.get("rule"));
  if (!Number.isInteger(rule)) return { error: "rule" };
  try {
    if (
      !(await allowAttempt(`report:${session.user.id}`, REPORTS_PER_HOUR, 3600))
    ) {
      return { error: "tooMany" };
    }
    const result = await reportContent(
      session.user.id,
      target,
      rule,
      String(formData.get("details") ?? ""),
    );
    return result.ok ? { sent: true } : { error: result.error };
  } catch (error) {
    console.error("Could not save a report", (error as Error).message);
    return { error: "unexpected" };
  }
}
