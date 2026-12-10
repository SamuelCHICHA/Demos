import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { allowAttempt } from "./rate-limit";

describe.skipIf(!process.env.DATABASE_URL)("allowAttempt", () => {
  it("allows up to the limit, then refuses", async () => {
    const key = `test:${randomUUID()}`;

    const results = [];
    for (let i = 0; i < 4; i++) results.push(await allowAttempt(key, 3, 60));

    expect(results).toEqual([true, true, true, false]);
  });

  it("starts counting again once the window has passed", async () => {
    const key = `test:${randomUUID()}`;

    expect(await allowAttempt(key, 1, 1)).toBe(true);
    expect(await allowAttempt(key, 1, 1)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(await allowAttempt(key, 1, 1)).toBe(true);
  });

  it("keeps separate counts for separate keys", async () => {
    expect(await allowAttempt(`test:${randomUUID()}`, 1, 60)).toBe(true);
    expect(await allowAttempt(`test:${randomUUID()}`, 1, 60)).toBe(true);
  });
});
