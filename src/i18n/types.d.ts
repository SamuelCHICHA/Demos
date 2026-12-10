import type messages from "../../messages/fr.json";

// Lets TypeScript check every translation key against the French messages.
declare module "next-intl" {
  interface AppConfig {
    Locale: "fr";
    Messages: typeof messages;
  }
}
