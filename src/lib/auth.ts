import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";

import { db } from "@/db";
import * as schema from "@/db/schema";

import { sendEmail, signInCodeEmail } from "./email";

export const auth = betterAuth({
  appName: "Demos",
  database: drizzleAdapter(db, { provider: "pg", schema }),
  session: {
    // Stay signed in for 30 days, extended each day the site is used.
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    storage: "database",
  },
  // Codes are only sent and checked by the app's own forms (server
  // actions, which apply their own limits), never through the public API.
  disabledPaths: [
    "/email-otp/send-verification-otp",
    "/email-otp/check-verification-otp",
    "/email-otp/verify-email",
    "/sign-in/email-otp",
    "/email-otp/request-password-reset",
    "/forget-password/email-otp",
    "/email-otp/reset-password",
    "/email-otp/request-email-change",
    "/email-otp/change-email",
  ],
  plugins: [
    // No passwords: people sign in, or sign up, with a code sent by email.
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      allowedAttempts: 5,
      // Encrypted with the app secret: a hash of a 6-digit code is easy to reverse.
      storeOTP: "encrypted",
      async sendVerificationOTP({ email, otp }) {
        // Not awaited, so the response time does not reveal anything.
        sendEmail(signInCodeEmail(email, otp)).catch((error: unknown) => {
          console.error("Could not send the sign-in code", error);
        });
      },
    }),
    // Must stay last: lets server actions set the session cookie.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
