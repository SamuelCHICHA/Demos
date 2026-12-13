import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  { name: "home", path: "/" },
  { name: "rules", path: "/rules" },
  { name: "moderation log", path: "/moderation/log" },
  { name: "moderator sign-up", path: "/moderation/apply" },
  { name: "sign-in", path: "/sign-in" },
  { name: "not found", path: "/cette-page-n-existe-pas" },
];

// WCAG 2.2 level A and AA, which RGAA 4 is based on.
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const { name, path } of pages) {
      test(`${name} page has no detectable accessibility problems`, async ({
        page,
      }) => {
        await page.goto(path);
        const results = await new AxeBuilder({ page })
          .withTags(wcagTags)
          .analyze();

        expect(results.violations).toEqual([]);
      });
    }
  });
}

test("the page is in French with a title", async ({ page }) => {
  await page.goto("/rules");

  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page).toHaveTitle("Règles de la communauté · Demos");
});

test("keyboard users can skip straight to the content", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Tab order differs in Safari");
  await page.goto("/");

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", {
    name: "Aller au contenu principal",
  });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();

  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("the navigation marks the current page", async ({ page }) => {
  await page.goto("/rules");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });

  await expect(
    nav.getByRole("link", { name: "Règles de la communauté" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Accueil" })).not.toHaveAttribute(
    "aria-current",
  );
});

test("unknown pages answer with a 404", async ({ page }) => {
  const response = await page.goto("/cette-page-n-existe-pas");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page introuvable" }),
  ).toBeVisible();
});
