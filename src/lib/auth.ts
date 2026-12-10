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
    customRules: {
      // At most 3 codes per minute from the same address.
      "/email-otp/send-verification-otp": { window: 60, max: 3 },
    },
  },
  plugins: [
    // No passwords: people sign in, or sign up, with a code sent by email.
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      allowedAttempts: 5,
      storeOTP: "hashed",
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
