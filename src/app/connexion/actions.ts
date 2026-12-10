"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

export type SignInState =
  | { step: "email"; email?: string; error?: "invalidEmail" | "unexpected" }
  | {
      step: "code";
      email: string;
      error?: "invalidCode" | "tooManyAttempts" | "expired" | "unexpected";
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
  try {
    await auth.api.signInEmailOTP({
      body: { email, otp },
      headers: await headers(),
    });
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

  redirect("/compte");
}

export async function signOutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
