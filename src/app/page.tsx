import { useTranslations } from "next-intl";

export default function Home() {
  const t = useTranslations("HomePage");

  return (
    <div className="flex max-w-2xl flex-col gap-6 py-12">
      <h1 className="text-4xl font-semibold tracking-tight text-balance">
        {t("title")}
      </h1>
      <p className="text-lg leading-8 text-pretty">{t("intro")}</p>
      <p className="text-muted text-base">{t("status")}</p>
    </div>
  );
}
