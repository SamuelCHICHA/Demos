import { expect, test } from "@playwright/test";

import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

test("visitors can browse the proposals of Paris", async ({ page }) => {
  await page.goto("/proposals");

  await expect(page).toHaveTitle("Propositions · Demos");
  const levels = page.getByRole("navigation", { name: "Niveaux" });
  await expect(levels.getByRole("link")).toHaveCount(6);
  await expect(
    levels.getByRole("link", { name: /^Paris \(commune\) :/ }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { level: 2, name: /pour Paris \(commune\)$/ }),
  ).toBeVisible();
  await expectNoAccessibilityProblemsInBothThemes(page);
});

test("a citizen publishes a proposal that anyone can find and read", async ({
  page,
  browser,
}, testInfo) => {
  // A title no other test uses, to search for it.
  const marker = `${testInfo.project.name}${Date.now()}`;
  const title = `Des fontaines à eau dans chaque parc ${marker}`;

  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  await writeDraft(page, { title, level: "Paris (commune)" });

  // Preview, then publish.
  await page
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("link", { name: /^Relire et publier/ })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByText("Ceci est un aperçu")).toBeVisible();
  await expectNoAccessibilityProblemsInBothThemes(page);

  const draftUrl = page.url();
  await page.getByLabel("J’ai relu ma proposition et je comprends").check();
  await page.getByRole("button", { name: "Publier la proposition" }).click();
  await expect(page.getByText("Ceci est un aperçu")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page).toHaveTitle(`${title} · Demos`);
  await expect(page.getByText("Cadrage")).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    title,
  );
  const proposalUrl = page.url();
  expect(proposalUrl).toBe(draftUrl);

  // It is no longer a draft, so it can't be edited.
  await page.goto("/proposals/drafts");
  await expect(page.getByRole("main")).not.toContainText(title);

  // Anyone can read it and find it in the feed of Paris.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(proposalUrl);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(
    visitor
      .getByRole("region", { name: "Texte complet" })
      .getByRole("paragraph"),
  ).toHaveCount(2);
  await expectNoAccessibilityProblemsInBothThemes(visitor);

  await visitor.goto("/proposals");
  await visitor.getByLabel("Mots à chercher").fill(`fontaines ${marker}`);
  await visitor
    .getByRole("button", { name: "Afficher les propositions" })
    .click();
  await expect(visitor).toHaveURL(/q=fontaines/);
  const results = visitor.getByRole("region", { name: /pour Paris/ });
  await expect(results.getByRole("link", { name: title })).toBeVisible();
  await expect(results.getByRole("heading", { level: 2 })).toHaveText(
    "1 proposition pour Paris (commune)",
  );
  // The other levels count the same search, and keep it when chosen.
  const levels = visitor.getByRole("navigation", { name: "Niveaux" });
  await expect(
    levels.getByRole("link", { name: "France (pays) : aucune proposition" }),
  ).toBeVisible();
  await expect(
    levels.getByRole("link", { name: "Paris (commune) : 1 proposition" }),
  ).toBeVisible();
  await levels.getByRole("link", { name: /^France \(pays\)/ }).click();
  await expect(visitor).toHaveURL(/area=country%3AFR&q=fontaines/);
  await expect(visitor.getByLabel("Mots à chercher")).toHaveValue(
    `fontaines ${marker}`,
  );
  await levels.getByRole("link", { name: /^Paris \(commune\)/ }).click();
  await expect(results.getByRole("link", { name: title })).toBeVisible();
  await expectNoAccessibilityProblemsInBothThemes(visitor);

  await visitor.getByLabel("Thème").selectOption("Santé");
  await visitor
    .getByRole("button", { name: "Afficher les propositions" })
    .click();
  await expect(visitor).toHaveURL(/category=health/);
  await expect(results.getByRole("link", { name: title })).toBeHidden();
  await visitorContext.close();
});

test("a draft stays private to its author", async ({
  page,
  browser,
}, testInfo) => {
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Lyon", /^Lyon Rhône/);
  await writeDraft(page, {
    title: "Un brouillon que personne d’autre ne voit",
    level: "Lyon (commune)",
  });
  await page.getByRole("link", { name: /^Relire et publier/ }).click();
  await expect(page.getByText("Ceci est un aperçu")).toBeVisible();

  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  // The page streams, so the status is already sent: check what it shows.
  await visitor.goto(page.url());
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(
    "Page introuvable",
  );
  await visitorContext.close();
});
