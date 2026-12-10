import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, phoneNumber } from "better-auth/plugins";

import { db } from "@/db";
import * as schema from "@/db/schema";

import { sendEmail, signInCodeEmail } from "./email";
import { phoneCodeSms, sendSms } from "./sms";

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
    "/phone-number/send-otp",
    "/phone-number/verify",
    "/sign-in/phone-number",
    "/phone-number/request-password-reset",
    "/phone-number/reset-password",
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
    // A confirmed phone number is needed to take part. Each number can
    // belong to one account only (unique in the database).
    phoneNumber({
      otpLength: 6,
      expiresIn: 60 * 10,
      // Codes are stored in clear: this version has no option to encrypt
      // them. They last 10 minutes and allow 5 tries.
      allowedAttempts: 5,
      sendOTP({ phoneNumber, code }) {
        // Not awaited, so the response time does not reveal anything.
        sendSms(phoneNumber, phoneCodeSms(code)).catch((error: unknown) => {
          console.error("Could not send the phone code", error);
        });
      },
    }),
    // Must stay last: lets server actions set the session cookie.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
