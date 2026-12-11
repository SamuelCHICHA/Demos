import { io } from "next/cache";
import { headers } from "next/headers";

import { auth } from "./auth";

/** The signed-in person's session, or null for a visitor. */
export async function getSession() {
  const requestHeaders = await headers();
  // Better Auth reads the current time to check the session cookie, which
  // must only happen at request time, never while Next.js prerenders.
  await io();
  return auth.api.getSession({ headers: requestHeaders });
}
