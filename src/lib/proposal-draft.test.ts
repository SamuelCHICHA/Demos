import { describe, expect, it } from "vitest";

import { type DraftValues, validateDraft } from "./proposal-draft";

const valid: DraftValues = {
  title: "Des fontaines à eau dans chaque parc",
  purpose: "Permettre à tout le monde de boire gratuitement pendant l’été.",
  body: "Installer au moins une fontaine à eau potable dans chaque parc et jardin public de la ville, en priorité dans les quartiers les plus chauds.",
  area: "commune:75056",
  category: "environment",
  durationDays: "30",
};

describe("validateDraft", () => {
  it("accepts a complete draft and tidies the text", () => {
    const result = validateDraft({
      ...valid,
      title: "  Des   fontaines à eau\tdans chaque parc ",
      body: `${valid.body}\r\n\r\n\r\n\r\nDeuxième paragraphe.  `,
    });
    expect(result).toEqual({
      ok: true,
      draft: {
        ...valid,
        title: "Des fontaines à eau dans chaque parc",
        body: `${valid.body}\n\nDeuxième paragraphe.`,
        durationDays: 30,
      },
    });
  });

  it("names every field that needs fixing", () => {
    const result = validateDraft({
      title: "Court",
      purpose: "",
      body: "x".repeat(20_001),
      area: "",
      category: "sport",
      durationDays: "6",
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        title: "tooShort",
        purpose: "missing",
        body: "tooLong",
        area: "missing",
        category: "invalid",
        durationDays: "tooShort",
      },
    });
  });

  it("keeps the length between 7 and 90 days", () => {
    expect(validateDraft({ ...valid, durationDays: "7" }).ok).toBe(true);
    expect(validateDraft({ ...valid, durationDays: "90" }).ok).toBe(true);
    expect(validateDraft({ ...valid, durationDays: "91" })).toMatchObject({
      errors: { durationDays: "tooLong" },
    });
    expect(validateDraft({ ...valid, durationDays: "3.5" })).toMatchObject({
      errors: { durationDays: "invalid" },
    });
  });
});
