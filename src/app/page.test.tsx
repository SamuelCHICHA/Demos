import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Home from "./page";

describe("Home page", () => {
  it("shows the Demos title and the Paris pilot notice", () => {
    const html = renderToStaticMarkup(<Home />);

    expect(html).toContain("<h1");
    expect(html).toContain("Demos");
    expect(html).toContain("Premier pilote à Paris");
  });
});
