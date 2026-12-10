"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { allowAttempt, clientIp } from "@/lib/rate-limit";

export type SignInState =
  | {
      step: "email";
      email?: string;
      error?: "invalidEmail" | "tooManyCodes" | "unexpected";
    }
  | {
      step: "code";
      email: string;
      error?:
        | "invalidCode"
        | "tooManyAttempts"
        | "expired"
        | "tooManyCodes"
        | "unexpected";
    };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * One form, two steps: first send a code to the email address, then check
 * the code and sign in. New addresses get an account automatically.
 */
export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const intent = formData.get("intent");
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!EMAIL.test(email) || email.length > 254) {
    return { step: "email", email, error: "invalidEmail" };
  }

  if (intent === "send-code") {
    // At most 3 codes a minute from one IP address, and 5 an hour for one
    // email address, so nobody can flood an inbox.
    const ip = await clientIp();
    const allowed =
      (!ip || (await allowAttempt(`email-code:ip:${ip}`, 3, 60))) &&
      (await allowAttempt(`email-code:email:${email}`, 5, 60 * 60));
    if (!allowed) {
      const step = formData.get("step") === "code" ? "code" : "email";
      return { step, email, error: "tooManyCodes" };
    }
    try {
      await auth.api.sendVerificationOTP({
        body: { email, type: "sign-in" },
        headers: await headers(),
      });
    } catch (error) {
      console.error("Could not create a sign-in code", error);
      return { step: "email", email, error: "unexpected" };
    }
    return { step: "code", email };
  }

  if (intent === "change-email") {
    return { step: "email", email };
  }

  const otp = String(formData.get("code") ?? "").replace(/\s/g, "");
  let phoneVerified = false;
  try {
    const { user } = await auth.api.signInEmailOTP({
      body: { email, otp },
      headers: await headers(),
    });
    // The returned type leaves out fields added by the phone plugin.
    phoneVerified = Boolean(
      (user as { phoneNumberVerified?: boolean | null }).phoneNumberVerified,
    );
  } catch (error) {
    if (error instanceof APIError) {
      const code = (error.body as { code?: string } | undefined)?.code;
      if (code === "TOO_MANY_ATTEMPTS") {
        return { step: "code", email, error: "tooManyAttempts" };
      }
      if (code === "OTP_EXPIRED") {
        return { step: "code", email, error: "expired" };
      }
      return { step: "code", email, error: "invalidCode" };
    }
    console.error("Could not sign in", error);
    return { step: "code", email, error: "unexpected" };
  }

  // New accounts go straight to confirming their phone number.
  redirect(phoneVerified ? "/compte" : "/compte/telephone");
}

export async function signOutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
