import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { rulebook } from "@/db/rulebook";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("RulesPage");
  return { title: t("title"), description: t("metaDescription") };
}

export default function RulesPage() {
  const t = useTranslations("RulesPage");

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        {t("title")}
      </h1>
      <p className="text-lg leading-8 text-pretty">{t("intro")}</p>
      <ol className="flex flex-col gap-6">
        {rulebook.map((rule) => (
          <li key={rule.number} className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold">
              {rule.number}. {rule.title}
            </h2>
            <p className="leading-7 text-pretty">{rule.description}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
