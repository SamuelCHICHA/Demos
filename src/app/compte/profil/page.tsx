import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getHomeArea } from "@/db/home-areas";
import { getSession } from "@/lib/session";

import { CommuneForm } from "./commune-form";
import { NameForm } from "./name-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ProfilePage");
  return { title: t("title") };
}

async function Profile() {
  const session = await getSession();
  if (!session) redirect("/connexion");
  const [home, t] = await Promise.all([
    getHomeArea(session.user.id),
    getTranslations("ProfilePage"),
  ]);

  const department = home?.levels.at(-2);
  const current =
    home && department
      ? {
          code: home.code,
          name: home.name,
          departmentCode: department.code,
          departmentName: department.name,
        }
      : null;
  const lockedUntil =
    home && home.nextChangeAt > new Date()
      ? home.nextChangeAt.toISOString()
      : null;

  return (
    <>
      <section aria-labelledby="titre-commune" className="flex flex-col gap-4">
        <h2 id="titre-commune" className="text-xl font-semibold">
          {t("commune.title")}
        </h2>
        <p className="text-pretty">{t("commune.intro")}</p>
        <CommuneForm current={current} lockedUntil={lockedUntil} />
        {home && (
          <div className="flex flex-col gap-2">
            <h3 className="font-medium">{t("commune.levelsTitle")}</h3>
            <ol className="flex flex-wrap gap-x-2 gap-y-1">
              {home.levels.map((level, index) => (
                <li key={`${level.level}-${level.code}`}>
                  {index > 0 && (
                    <span aria-hidden="true" className="text-muted me-2">
                      ›
                    </span>
                  )}
                  {level.name}
                  <span className="sr-only">
                    {" "}
                    ({t(`commune.levels.${level.level}`)})
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section aria-labelledby="titre-nom" className="flex flex-col gap-4">
        <h2 id="titre-nom" className="text-xl font-semibold">
          {t("name.title")}
        </h2>
        <NameForm name={session.user.name} />
      </section>
    </>
  );
}

export default async function ProfilePage() {
  const t = await getTranslations("ProfilePage");

  return (
    <div className="flex max-w-md flex-col gap-10">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Profile />
      </Suspense>
    </div>
  );
}
