import { createHmac, randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { headers } from "next/headers";

import { db } from "@/db";
import { rateLimit } from "@/db/schema";

/**
 * Counts an attempt under `key` and says whether it is allowed: at most
 * `max` attempts in each window of `windowSeconds`.
 *
 * Keys are hashed with the app secret, so the table never holds an email
 * address, phone number or IP address in clear.
 */
export async function allowAttempt(
  key: string,
  max: number,
  windowSeconds: number,
): Promise<boolean> {
  const hashedKey = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "")
    .update(key)
    .digest("hex");
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;

  const [row] = await db
    .insert(rateLimit)
    .values({ id: randomUUID(), key: hashedKey, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} < ${windowStart} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} < ${windowStart} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });

  return (row?.count ?? 1) <= max;
}

/**
 * The visitor's IP address, when the hosting platform provides it.
 *
 * Browser tests run every visitor from the same machine, so they turn
 * limits by IP address off with RATE_LIMIT_BY_IP=off. Limits by email
 * address, phone number and account still apply.
 */
export async function clientIp(): Promise<string | null> {
  if (process.env.RATE_LIMIT_BY_IP === "off") return null;
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || null;
}
