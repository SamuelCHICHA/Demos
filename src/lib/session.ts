import { headers } from "next/headers";

import { auth } from "./auth";

/** The signed-in person's session, or null for a visitor. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
