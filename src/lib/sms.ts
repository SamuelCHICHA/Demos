import { sendEmail } from "./email";

/**
 * Sends a text message.
 *
 * No SMS provider is chosen yet. With SMS_TRANSPORT=mailpit (development
 * and tests), each message becomes an email caught by Mailpit, addressed to
 * <number>@sms.localhost, so it can be read at http://localhost:8025.
 */
export async function sendSms(to: string, text: string) {
  if (process.env.SMS_TRANSPORT === "mailpit") {
    await sendEmail({
      to: `${to.replace(/\D/g, "")}@sms.localhost`,
      subject: text,
      text,
      html: `<p>${text}</p>`,
    });
    return;
  }
  throw new Error("No SMS provider is configured (SMS_TRANSPORT).");
}

/** The text message with the code that confirms a phone number. */
export function phoneCodeSms(code: string) {
  const text = `${code} est votre code Demos pour confirmer votre numéro. Il est valable 10 minutes.`;
  // The last line lets browsers offer to fill in the code, and only on our
  // own site (WebOTP and autocomplete="one-time-code").
  const domain = process.env.BETTER_AUTH_URL
    ? new URL(process.env.BETTER_AUTH_URL).hostname
    : null;
  return domain ? `${text}\n\n@${domain} #${code}` : text;
}
