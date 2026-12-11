import { describe, expect, it } from "vitest";

import { parseSources, validateArgument } from "./arguments";

const valid = {
  side: "pro",
  claim: "Les volets extérieurs rafraîchissent vraiment",
  body: "Ils arrêtent le soleil avant la vitre, donc avant que la chaleur n’entre.",
  sources: "",
};

describe("parseSources", () => {
  it("keeps one link per line, without blanks or repeats", () => {
    expect(
      parseSources(
        " https://www.ademe.fr/guide \n\nhttps://www.ademe.fr/guide\r\nhttp://exemple.fr",
      ),
    ).toEqual({
      ok: true,
      sources: ["https://www.ademe.fr/guide", "http://exemple.fr/"],
    });
    expect(parseSources("")).toEqual({ ok: true, sources: [] });
  });

  it("refuses other kinds of links, and more than 5", () => {
    expect(parseSources("javascript:alert(1)")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(parseSources("www.ademe.fr")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(
      parseSources(
        Array.from({ length: 6 }, (_, i) => `https://a.fr/${i}`).join("\n"),
      ),
    ).toEqual({ ok: false, error: "tooMany" });
  });
});

describe("validateArgument", () => {
  it("accepts an argument without sources", () => {
    expect(validateArgument(valid)).toEqual({
      ok: true,
      argument: { ...valid, sources: [] },
    });
  });

  it("explains each problem", () => {
    expect(
      validateArgument({
        side: "peut-être",
        claim: "Court",
        body: "",
        sources: "pas un lien",
      }),
    ).toEqual({
      ok: false,
      errors: {
        side: "invalid",
        claim: "tooShort",
        body: "missing",
        sources: "invalid",
      },
    });
  });
});
