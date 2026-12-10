"use server";

import { refresh } from "next/cache";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { setHomeArea } from "@/db/home-areas";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getSession } from "@/lib/session";

export type NameState = {
  error?: "tooShort" | "tooLong" | "unexpected";
  saved?: boolean;
};

export async function saveNameAction(
  _previous: NameState,
  formData: FormData,
): Promise<NameState> {
  const session = await getSession();
  if (!session) redirect("/connexion");

  const name = String(formData.get("name") ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length < 2) return { error: "tooShort" };
  if (name.length > 50) return { error: "tooLong" };

  try {
    // Written directly: Better Auth's updateUser also rewrites the session
    // cookie, which makes Next.js re-render the page and lose what the
    // person is typing in the commune field.
    await db.update(user).set({ name }).where(eq(user.id, session.user.id));
  } catch (error) {
    console.error("Could not save the display name", error);
    return { error: "unexpected" };
  }
  // No refresh(): nothing else on this page shows the name, and refreshing
  // would reset what the person is typing in the commune field.
  return { saved: true };
}

export type CommuneState = {
  error?: "missing" | "unknownCommune" | "tooSoon" | "unexpected";
  nextChangeAt?: string;
  saved?: boolean;
};

export async function saveCommuneAction(
  _previous: CommuneState,
  formData: FormData,
): Promise<CommuneState> {
  const session = await getSession();
  if (!session) redirect("/connexion");

  const code = String(formData.get("commune") ?? "").trim();
  if (!code) return { error: "missing" };

  try {
    const result = await setHomeArea(session.user.id, code);
    if (!result.ok) {
      return result.error === "tooSoon"
        ? { error: "tooSoon", nextChangeAt: result.nextChangeAt.toISOString() }
        : { error: result.error };
    }
  } catch (error) {
    console.error("Could not save the home commune", error);
    return { error: "unexpected" };
  }
  // Show the new levels below the form.
  refresh();
  return { saved: true };
}
