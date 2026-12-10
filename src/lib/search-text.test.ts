import { describe, expect, it } from "vitest";

import { toSearchText } from "./search-text";

describe("toSearchText", () => {
  it.each([
    ["Saint-Étienne", "saint etienne"],
    ["L'Haÿ-les-Roses", "l hay les roses"],
    ["Œuilly", "oeuilly"],
    ["  Paris  ", "paris"],
    ["Villeneuve-d’Ascq", "villeneuve d ascq"],
  ])("turns %j into %j", (input, expected) => {
    expect(toSearchText(input)).toBe(expected);
  });
});
