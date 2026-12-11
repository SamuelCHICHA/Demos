"use server";

import { findReceipt } from "@/db/results";
import { allowAttempt, clientIp } from "@/lib/rate-limit";

export type VerifyState = {
  found?: "final" | "subtext" | "missing";
  error?: "invalid" | "tooMany" | "unexpected";
};

/** At most this many checks an hour from one address. */
const CHECKS_PER_HOUR = 30;

/** Whether a verification code is among a proposal's frozen results. */
export async function verifyReceiptAction(
  _previous: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const id = String(formData.get("proposalId") ?? "");
  const code = String(formData.get("code") ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!/^\d{1,9}$/.test(id) || code.length !== 12) return { error: "invalid" };
  try {
    const ip = await clientIp();
    if (ip && !(await allowAttempt(`receipt:${ip}`, CHECKS_PER_HOUR, 3600))) {
      return { error: "tooMany" };
    }
    const question = await findReceipt(Number(id), code);
    return {
      found: !question
        ? "missing"
        : question.startsWith("proposal:")
          ? "final"
          : "subtext",
    };
  } catch (error) {
    // Never log the code.
    console.error("Could not check a code", (error as Error).message);
    return { error: "unexpected" };
  }
}
