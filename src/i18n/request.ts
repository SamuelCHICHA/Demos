import { getRequestConfig } from "next-intl/server";

/** The only language for the Paris pilot. */
export const defaultLocale = "fr";

export default getRequestConfig(async () => ({
  locale: defaultLocale,
  messages: (await import(`../../messages/${defaultLocale}.json`)).default,
}));
