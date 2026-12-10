import { describe, expect, it } from "vitest";

import { signInCodeEmail } from "./email";

describe("signInCodeEmail", () => {
  const email = signInCodeEmail("camille@exemple.fr", "482913");

  it("puts the code first in the subject, so it shows in notifications", () => {
    expect(email.subject).toBe("482913 est votre code de connexion à Demos");
  });

  it("includes the code in the text and HTML versions, in French", () => {
    expect(email.to).toBe("camille@exemple.fr");
    expect(email.text).toContain("482913");
    expect(email.html).toContain("482913");
    expect(email.html).toContain('lang="fr"');
  });
});
