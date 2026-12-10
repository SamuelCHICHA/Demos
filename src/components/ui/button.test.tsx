import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button", () => {
  it("renders a real, typed button element", () => {
    const html = renderToStaticMarkup(<Button>Voter</Button>);

    expect(html).toMatch(/^<button[^>]*type="button"/);
    expect(html).toContain(">Voter</button>");
  });

  it("is announced as disabled when it cannot be used", () => {
    const html = renderToStaticMarkup(<Button isDisabled>Voter</Button>);

    expect(html).toContain("disabled");
  });
});
