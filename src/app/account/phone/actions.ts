"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { allowAttempt } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";

export type PhoneState =
  | {
      step: "phone";
      phone?: string;
      error?: "invalidPhone" | "tooManyCodes" | "unexpected";
    }
  | {
      step: "code";
      phone: string;
      error?:
        | "invalidCode"
        | "expired"
        | "tooManyAttempts"
        | "tooManyCodes"
        | "numberTaken"
        | "unexpected";
    };

/**
 * One form, two steps: send a code by SMS to the number, then check the
 * code and save the number on the signed-in account.
 */
export async function verifyPhoneAction(
  _previous: PhoneState,
  formData: FormData,
): Promise<PhoneState> {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const intent = formData.get("intent");
  const typed = String(formData.get("phone") ?? "");

  if (intent === "change-number") {
    return { step: "phone", phone: typed };
  }

  const phoneNumber = normalizePhone(typed);
  if (!phoneNumber) {
    return { step: "phone", phone: typed, error: "invalidPhone" };
  }

  if (intent === "send-code") {
    // Text messages cost money and can be used to harass someone: at most
    // 3 codes every 10 minutes and 5 a day per account, 5 a day per number.
    const userId = session.user.id;
    const allowed =
      (await allowAttempt(`phone-code:user:${userId}`, 3, 60 * 10)) &&
      (await allowAttempt(`phone-code:user-day:${userId}`, 5, 60 * 60 * 24)) &&
      (await allowAttempt(`phone-code:phone:${phoneNumber}`, 5, 60 * 60 * 24));
    if (!allowed) {
      const step = formData.get("step") === "code" ? "code" : "phone";
      return { step, phone: typed, error: "tooManyCodes" };
    }

    try {
      await auth.api.sendPhoneNumberOTP({
        body: { phoneNumber },
        headers: await headers(),
      });
    } catch (error) {
      console.error("Could not create a phone code", error);
      return { step: "phone", phone: typed, error: "unexpected" };
    }
    return { step: "code", phone: typed };
  }

  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  try {
    await auth.api.verifyPhoneNumber({
      body: {
        phoneNumber,
        code,
        updatePhoneNumber: true,
        disableSession: true,
      },
      headers: await headers(),
    });
  } catch (error) {
    const errorCode =
      error instanceof APIError
        ? (error.body as { code?: string } | undefined)?.code
        : undefined;
    switch (errorCode) {
      case "PHONE_NUMBER_EXIST":
        return { step: "code", phone: typed, error: "numberTaken" };
      case "TOO_MANY_ATTEMPTS":
        return { step: "code", phone: typed, error: "tooManyAttempts" };
      case "OTP_EXPIRED":
      case "OTP_NOT_FOUND":
        return { step: "code", phone: typed, error: "expired" };
      case "INVALID_OTP":
        return { step: "code", phone: typed, error: "invalidCode" };
    }
    // Two accounts confirming the same number at the same moment: the
    // database's unique constraint stops the second one.
    if (
      String((error as { cause?: { code?: string } })?.cause?.code) === "23505"
    ) {
      return { step: "code", phone: typed, error: "numberTaken" };
    }
    console.error("Could not verify the phone number", error);
    return { step: "code", phone: typed, error: "unexpected" };
  }

  // Next step for new accounts: choosing their commune.
  redirect("/account/profile");
}
