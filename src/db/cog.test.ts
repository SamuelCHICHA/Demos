import { describe, expect, it } from "vitest";

import { buildFranceAreas } from "./cog";

describe("France areas from the INSEE files", () => {
  const areas = buildFranceAreas();
  const count = (level: string) =>
    areas.filter((area) => area.level === level).length;

  it("has one world, one continent and one country", () => {
    expect([count("world"), count("continent"), count("country")]).toEqual([
      1, 1, 1,
    ]);
  });

  it("has every région, département and commune of 2026", () => {
    expect(count("region")).toBe(18);
    expect(count("department")).toBe(101);
    expect(count("commune")).toBe(34875);
  });

  it("gives every area a unique path", () => {
    const paths = new Set(areas.map((area) => area.path));
    expect(paths.size).toBe(areas.length);
  });

  it("only uses characters that ltree accepts", () => {
    for (const area of areas) {
      expect(area.path).toMatch(/^[a-z0-9_]+(\.[a-z0-9_]+)*$/);
    }
  });

  it("places Paris under its département, région and France", () => {
    const paris = areas.find(
      (area) => area.level === "commune" && area.code === "75056",
    );
    expect(paris).toMatchObject({
      name: "Paris",
      path: "world.europe.fr.r11.d75.c75056",
    });
  });
});
