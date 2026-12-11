import { describe, expect, it } from "vitest";

import { validateSubtext } from "./subtext";

const valid = {
  point: "new",
  pointTitle: "Article 2 : financement",
  body: "Financer les travaux par le budget participatif.",
  purpose: "Sans financement clair, la mesure ne pourra pas être appliquée.",
};

describe("validateSubtext", () => {
  it("accepts a subtext on a new point, cleaned", () => {
    expect(
      validateSubtext({ ...valid, pointTitle: "  Article 2 :   financement " }),
    ).toEqual({
      ok: true,
      subtext: {
        point: { title: "Article 2 : financement" },
        body: valid.body,
        purpose: valid.purpose,
      },
    });
  });

  it("accepts a subtext on an existing point, without a title", () => {
    expect(validateSubtext({ ...valid, point: "12", pointTitle: "" })).toEqual({
      ok: true,
      subtext: { point: { id: 12 }, body: valid.body, purpose: valid.purpose },
    });
  });

  it("explains each problem", () => {
    expect(
      validateSubtext({
        point: "douze",
        pointTitle: "",
        body: "Court",
        purpose: "x".repeat(601),
      }),
    ).toEqual({
      ok: false,
      errors: { point: "invalid", body: "tooShort", purpose: "tooLong" },
    });
    expect(validateSubtext({ ...valid, pointTitle: " " })).toEqual({
      ok: false,
      errors: { pointTitle: "missing" },
    });
  });
});
