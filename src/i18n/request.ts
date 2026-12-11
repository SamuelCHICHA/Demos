import { getRequestConfig } from "next-intl/server";

/** The only language for the Paris pilot. */
export const defaultLocale = "fr";

export default getRequestConfig(async () => ({
  locale: defaultLocale,
  // Dates and times are shown in Paris time, wherever the server runs.
  timeZone: "Europe/Paris",
  messages: (await import(`../../messages/${defaultLocale}.json`)).default,
}));
