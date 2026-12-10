import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getHomeArea } from "@/db/home-areas";
import { areaKey } from "@/db/proposals";
import { getSession } from "@/lib/session";

import type { AreaChoice } from "./draft-form";

export type Author =
  | { ready: true; userId: string; areas: AreaChoice[] }
  | { ready: false; needs: "phone" | "commune" };

/**
 * Who is writing, and where they can propose: their commune and every
 * level above it. Writing needs a confirmed phone number and a commune.
 */
export async function getAuthor(): Promise<Author> {
  const session = await getSession();
  if (!session) redirect("/connexion");
  if (!session.user.phoneNumberVerified)
    return { ready: false, needs: "phone" };

  const home = await getHomeArea(session.user.id);
  if (!home) return { ready: false, needs: "commune" };

  return {
    ready: true,
    userId: session.user.id,
    // Smallest first, the level most proposals belong to.
    areas: home.levels
      .map((area) => ({
        key: areaKey(area),
        name: area.name,
        level: area.level,
      }))
      .reverse(),
  };
}

/** Says what is missing before the person can write, with a link to it. */
export async function AuthorNeeds({ needs }: { needs: "phone" | "commune" }) {
  const t = await getTranslations("DraftForm.needs");
  return (
    <div className="flex flex-col gap-3 rounded-md border border-current/30 p-4">
      <p>{t(needs)}</p>
      <Link
        href={needs === "phone" ? "/compte/telephone" : "/compte/profil"}
        className="self-start font-medium underline underline-offset-4"
      >
        {t(needs === "phone" ? "phoneLink" : "communeLink")}
      </Link>
    </div>
  );
}
