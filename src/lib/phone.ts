import { parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Turns what someone typed ("06 12 34 56 78", "+33 6 12…") into the
 * international format stored in the database ("+33612345678"), or null if
 * it is not a valid phone number. Numbers without a country code are read
 * as French.
 */
export function normalizePhone(input: string): string | null {
  const phone = parsePhoneNumberFromString(input.trim(), "FR");
  return phone?.isValid() ? phone.number : null;
}

/** Shows a stored number the way people write it: "06 12 34 56 78". */
export function formatPhone(e164: string): string {
  const phone = parsePhoneNumberFromString(e164);
  if (!phone) return e164;
  return phone.country === "FR"
    ? phone.formatNational()
    : phone.formatInternational();
}
