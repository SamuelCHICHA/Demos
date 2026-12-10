import { useTranslations } from "next-intl";

/** Lets keyboard users jump past the header straight to the page content. */
export function SkipLink() {
  const t = useTranslations("Layout");

  return (
    <a
      href="#contenu"
      className="bg-foreground text-background fixed start-4 top-4 z-50 -translate-y-24 rounded-md px-4 py-3 focus-visible:translate-y-0"
    >
      {t("skipToContent")}
    </a>
  );
}
