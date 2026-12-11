import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { subscribeToDebate } from "@/lib/debate-events";

import {
  cancelDebate,
  listDebates,
  listMessages,
  messageBlock,
  postMessage,
  scheduleDebate,
} from "./debates";
import { setHomeArea } from "./home-areas";
import { db } from "./index";
import { publishDraft, saveDraft } from "./proposals";
import { debates, proposals, user } from "./schema";
import { seedAreas } from "./seed";

describe.skipIf(!process.env.DATABASE_URL)("debates", () => {
  const author = randomUUID();
  const reader = randomUUID();
  const noPhone = randomUUID();
  const everyone = [author, reader, noPhone];
  let proposalId: number;
  const hour = 3_600_000;

  beforeAll(async () => {
    await seedAreas();
    await db.insert(user).values(
      everyone.map((id) => ({
        id,
        name: id === reader ? "Lou" : "",
        email: `${id}@exemple.fr`,
        emailVerified: true,
        phoneNumberVerified: id !== noPhone,
      })),
    );
    await setHomeArea(author, "75056");
    const draft = await saveDraft(author, {
      title: "Des bancs à l’ombre dans chaque square",
      purpose: "Pouvoir s’asseoir au frais pendant les vagues de chaleur.",
      body: "Installer des bancs sous les arbres de chaque square.",
      area: "commune:75056",
      category: "environment",
      durationDays: 30,
    });
    if (!draft.ok) throw new Error("not saved");
    proposalId = draft.id;
    await publishDraft(author, proposalId);
  }, 60_000);

  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, everyone));
  });

  const topic = "Où mettre les premiers bancs ?";
  const inHours = (hours: number) => new Date(Date.now() + hours * hour);

  it("lets only the author schedule, a few at a time", async () => {
    const debate = { topic, startsAt: inHours(1), endsAt: inHours(2) };
    expect(await scheduleDebate(reader, proposalId, debate)).toEqual({
      ok: false,
      error: "notAuthor",
    });
    const created = [];
    for (let i = 0; i < 3; i++) {
      created.push(await scheduleDebate(author, proposalId, debate));
    }
    expect(created.every((result) => result.ok)).toBe(true);
    expect(await scheduleDebate(author, proposalId, debate)).toEqual({
      ok: false,
      error: "tooMany",
    });

    const first = created[0]!;
    if (!first.ok) throw new Error();
    expect(await cancelDebate(reader, first.id)).toBe(false);
    expect(await cancelDebate(author, first.id)).toBe(true);
    const listed = await listDebates(proposalId);
    expect(listed.find((d) => d.id === first.id)?.state).toBe("cancelled");
    expect((await scheduleDebate(author, proposalId, debate)).ok).toBe(true);
  });

  it("takes messages only while live, and announces them", async () => {
    const [upcoming] = await listDebates(proposalId);
    expect(await messageBlock(reader, upcoming!.id)).toBe("notLive");

    // Move one debate to now.
    await db
      .update(debates)
      .set({ startsAt: inHours(-0.5), endsAt: inHours(0.5) })
      .where(eq(debates.id, upcoming!.id));
    expect(await messageBlock(null, upcoming!.id)).toBe("signedOut");
    expect(await messageBlock(noPhone, upcoming!.id)).toBe("phone");
    expect(await messageBlock(reader, upcoming!.id)).toBeUndefined();

    const heard: number[] = [];
    const stop = await subscribeToDebate(upcoming!.id, (id) => heard.push(id));
    const posted = await postMessage(reader, upcoming!.id, {
      body: "Près des écoles d’abord.",
      image: null,
    });
    const withImage = await postMessage(author, upcoming!.id, {
      body: "",
      image: {
        key: `${randomUUID()}.webp`,
        width: 800,
        height: 600,
        alt: "Un square",
      },
    });
    if (!posted.ok || !withImage.ok) throw new Error("not posted");
    await expect.poll(() => heard).toEqual([posted.id, withImage.id]);
    stop();

    const messages = await listMessages(upcoming!.id);
    expect(messages).toMatchObject([
      {
        id: posted.id,
        authorName: "Lou",
        body: "Près des écoles d’abord.",
        image: null,
      },
      {
        id: withImage.id,
        image: { width: 800, height: 600, alt: "Un square" },
      },
    ]);
    expect(await listMessages(upcoming!.id, { after: posted.id })).toHaveLength(
      1,
    );
  });

  it("closes with the result", async () => {
    await db
      .update(proposals)
      .set({ status: "result" })
      .where(eq(proposals.id, proposalId));
    const [debate] = await listDebates(proposalId);
    expect(await messageBlock(reader, debate!.id)).toBe("closed");
    expect(
      await scheduleDebate(author, proposalId, {
        topic,
        startsAt: inHours(1),
        endsAt: inHours(2),
      }),
    ).toEqual({ ok: false, error: "closed" });
  });
});
