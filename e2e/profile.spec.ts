import { expect, test } from "@playwright/test";

import {
  expectNoAccessibilityProblems,
  signUpWithPhone,
  uniqueEmail,
} from "./helpers";

test("visitors are asked to sign in before editing a profile", async ({
  page,
}) => {
  await page.goto("/compte/profil");

  await expect(page).toHaveURL(/\/connexion$/);
});

test("a new account picks a display name and a home commune", async ({
  page,
}, testInfo) => {
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await expect(page).toHaveTitle("Mon profil · Demos");
  // This page needs an account, so it is checked here in both themes rather
  // than in accessibility.spec.ts.
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expectNoAccessibilityProblems(page);
  }

  await page.getByLabel("Nom ou pseudonyme").fill("Camille");
  await page.getByRole("button", { name: "Enregistrer le nom" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Votre nom affiché est enregistré.",
  );

  // Accents, case and hyphens do not matter when searching.
  const commune = page.getByRole("combobox", {
    name: "Commune où vous habitez",
  });
  await commune.click();
  await commune.pressSequentially("saint etienne");
  const option = page.getByRole("option", { name: /^Saint-Étienne Loire/ });
  await expect(option).toBeVisible();
  // While suggestions are open, React Aria hides the rest of the page from
  // screen readers on purpose, so they stay in the list; focus stays in
  // the field and Tab closes the list. axe flags that as "aria-hidden-focus".
  await expectNoAccessibilityProblems(page, {
    disableRules: ["aria-hidden-focus"],
  });
  if (testInfo.project.name === "mobile") {
    // Headless Chromium with touch emulation keeps React Aria's list
    // transparent, so a tap can't reach it. It works in a real phone browser;
    // here we pick the first suggestion with the keyboard instead.
    await commune.press("ArrowDown");
    await commune.press("Enter");
  } else {
    await option.click();
  }
  await expect(commune).toHaveValue("Saint-Étienne (42)");

  await page.getByRole("button", { name: "Enregistrer la commune" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Votre commune est enregistrée." }),
  ).toBeVisible();
  const levels = page.getByRole("list").filter({ hasText: "Monde" });
  await expect(levels).toContainText("Auvergne-Rhône-Alpes");
  await expect(levels).toContainText("Loire");

  // Changing again right away is refused, with the date it becomes possible.
  await commune.fill("");
  await commune.pressSequentially("Lyon");
  const lyon = page.getByRole("option", { name: /^Lyon Rhône/ });
  await expect(lyon).toBeVisible();
  if (testInfo.project.name === "mobile") {
    await commune.press("ArrowDown");
    await commune.press("Enter");
  } else {
    await lyon.click();
  }
  await page.getByRole("button", { name: "Enregistrer la commune" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "il y a moins de 3 mois" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Mon compte" }).click();
  await expect(page.getByText("Nom affiché : Camille")).toBeVisible();
  await expect(page.getByText("Commune : Saint-Étienne")).toBeVisible();
});
