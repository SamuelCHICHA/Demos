import { describe, expect, it } from "vitest";

import {
  debateState,
  parseParisTime,
  toParisInput,
  validateDebate,
  validateMessage,
} from "./debates";

describe("parseParisTime", () => {
  it("reads Paris time in winter and in summer", () => {
    expect(parseParisTime("2026-12-14T18:30")?.toISOString()).toBe(
      "2026-12-14T17:30:00.000Z",
    );
    expect(parseParisTime("2027-07-01T09:00")?.toISOString()).toBe(
      "2027-07-01T07:00:00.000Z",
    );
  });

  it("refuses times that don't exist, and other text", () => {
    // Clocks go from 2:00 to 3:00 on 28 March 2027.
    expect(parseParisTime("2027-03-28T02:30")).toBeNull();
    expect(parseParisTime("14/12/2026 18:30")).toBeNull();
    expect(parseParisTime("")).toBeNull();
  });

  it("round-trips with toParisInput", () => {
    const date = new Date("2026-12-14T17:30:00Z");
    expect(toParisInput(date)).toBe("2026-12-14T18:30");
    expect(parseParisTime(toParisInput(date))).toEqual(date);
  });
});

describe("validateDebate", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const latestEnd = new Date("2027-01-09T12:00:00Z");

  it("accepts a debate in the future", () => {
    expect(
      validateDebate(
        {
          topic: " Qui paiera les volets ? ",
          startsAt: "2026-12-14T18:30",
          duration: "90",
        },
        { now, latestEnd },
      ),
    ).toEqual({
      ok: true,
      debate: {
        topic: "Qui paiera les volets ?",
        startsAt: new Date("2026-12-14T17:30:00Z"),
        endsAt: new Date("2026-12-14T19:00:00Z"),
      },
    });
  });

  it("explains each problem", () => {
    expect(
      validateDebate(
        { topic: "Court", startsAt: "2026-12-10T18:30", duration: "45" },
        { now, latestEnd },
      ),
    ).toEqual({
      ok: false,
      errors: { topic: "tooShort", startsAt: "past", duration: "invalid" },
    });
    expect(
      validateDebate(
        {
          topic: "Le débat de la dernière heure",
          startsAt: "2027-01-09T12:30",
          duration: "60",
        },
        { now, latestEnd },
      ),
    ).toEqual({ ok: false, errors: { startsAt: "afterVote" } });
  });
});

describe("debateState", () => {
  const debate = {
    startsAt: new Date("2026-12-14T17:30:00Z"),
    endsAt: new Date("2026-12-14T19:00:00Z"),
    cancelledAt: null,
  };
  it("follows the clock", () => {
    expect(debateState(debate, new Date("2026-12-14T17:29:59Z"))).toBe(
      "upcoming",
    );
    expect(debateState(debate, new Date("2026-12-14T17:30:00Z"))).toBe("live");
    expect(debateState(debate, new Date("2026-12-14T19:00:00Z"))).toBe("ended");
    expect(
      debateState({ ...debate, cancelledAt: new Date() }, new Date()),
    ).toBe("cancelled");
  });
});

describe("validateMessage", () => {
  it("needs text or an image, and a description for the image", () => {
    expect(
      validateMessage({ body: "  Bonjour  ", imageAlt: "", hasImage: false }),
    ).toEqual({ ok: true, body: "Bonjour", imageAlt: null });
    expect(
      validateMessage({ body: " ", imageAlt: "", hasImage: false }),
    ).toEqual({ ok: false, errors: { body: "missing" } });
    expect(
      validateMessage({ body: "", imageAlt: "Un", hasImage: true }),
    ).toEqual({ ok: false, errors: { imageAlt: "tooShort" } });
    expect(
      validateMessage({
        body: "",
        imageAlt: "Une façade avec des volets",
        hasImage: true,
      }),
    ).toEqual({ ok: true, body: "", imageAlt: "Une façade avec des volets" });
  });
});
