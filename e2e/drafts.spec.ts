import { expect, test } from "@playwright/test";

import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUp,
  signUpWithPhone,
  uniqueEmail,
} from "./helpers";

const body =
  "Installer au moins une fontaine à eau potable dans chaque parc et jardin public, en commençant par les quartiers où il fait le plus chaud l’été.";

test("visitors are asked to sign in before writing a proposal", async ({
  page,
}) => {
  await page.goto("/proposals/new");

  await expect(page).toHaveURL(/\/sign-in$/);
});

test("writing a proposal needs a confirmed phone number", async ({
  page,
}, testInfo) => {
  await signUp(page, uniqueEmail(testInfo));
  await page.goto("/proposals/new");

  await expect(
    page.getByText("Confirmez votre numéro de téléphone pour pouvoir écrire"),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Confirmer mon numéro de téléphone" })
    .click();
  await expect(page).toHaveURL(/\/account\/phone$/);
});

test("a citizen writes a draft, then edits it", async ({ page }, testInfo) => {
  await signUpWithPhone(page, uniqueEmail(testInfo));

  // The levels come from the commune, so it is asked for first.
  await page.goto("/proposals/new");
  await page.getByRole("link", { name: "Choisir ma commune" }).click();
  await chooseCommune(page, "Paris", /^Paris Paris/);

  await page.goto("/proposals/new");
  await expect(page).toHaveTitle("Nouvelle proposition · Demos");
  const levels = page.getByRole("group", { name: "Niveau" });
  await expect(levels.getByRole("radio")).toHaveCount(6);
  await expectNoAccessibilityProblemsInBothThemes(page);

  await page.getByLabel("Titre").fill("Des fontaines à eau dans chaque parc");
  await page
    .getByLabel("Objectif")
    .fill("Permettre à tout le monde de boire gratuitement pendant l’été.");
  await page.getByLabel("Texte complet").fill(body);
  await levels.getByLabel("Île-de-France (région)").check();
  await page.getByLabel("Thème").selectOption("Environnement et climat");
  await page.getByLabel("Durée en jours").fill("14");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();

  await expect(page).toHaveURL(/\/proposals\/drafts\?saved=\d+$/);
  await expect(page.getByRole("status")).toHaveText(
    "Votre brouillon est enregistré.",
  );
  const draft = page.getByRole("listitem").filter({
    has: page.getByRole("link", {
      name: "Des fontaines à eau dans chaque parc",
    }),
  });
  await expect(draft).toContainText("Île-de-France (région)");
  await expectNoAccessibilityProblemsInBothThemes(page);

  await draft
    .getByRole("link", {
      name: "Des fontaines à eau dans chaque parc",
      exact: true,
    })
    .click();
  await expect(page).toHaveTitle("Modifier le brouillon · Demos");
  await expect(page.getByLabel("Titre")).toHaveValue(
    "Des fontaines à eau dans chaque parc",
  );
  await expect(levels.getByLabel("Île-de-France (région)")).toBeChecked();
  await expect(page.getByLabel("Thème")).toHaveValue("environment");
  await expect(page.getByLabel("Durée en jours")).toHaveValue("14");
  await expectNoAccessibilityProblemsInBothThemes(page);

  await page.getByLabel("Titre").fill("Des fontaines dans tous les parcs");
  await levels.getByLabel("Paris (commune)").check();
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();

  await expect(page.getByRole("status")).toHaveText(
    "Votre brouillon est enregistré.",
  );
  const edited = page.getByRole("main").getByRole("listitem");
  await expect(edited).toHaveCount(1);
  await expect(edited).toContainText("Des fontaines dans tous les parcs");
  await expect(edited).toContainText("Paris (commune)");
});

test("the server's checks point to the field to fix", async ({
  page,
}, testInfo) => {
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Lyon", /^Lyon Rhône/);
  await page.goto("/proposals/new");

  await page.getByLabel("Titre").fill("Trop court");
  await page.getByLabel("Texte complet").fill(body);
  await page.getByLabel("Durée en jours").fill("120");
  // Skip the browser's own checks to reach the server's.
  await page
    .locator("form")
    .filter({ has: page.getByLabel("Titre") })
    .evaluate((form: HTMLFormElement) => (form.noValidate = true));
  await page.getByLabel("Titre").fill("Court");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();

  await expect(
    page.getByRole("alert").filter({
      hasText:
        "Le brouillon n’est pas enregistré. Corrigez les champs signalés.",
    }),
  ).toBeVisible();
  const title = page.getByLabel("Titre");
  await expect(title).toBeFocused();
  await expect(title).toHaveAttribute("aria-invalid", "true");
  await expect(title).toHaveAccessibleDescription(
    /Le titre doit faire au moins 10 caractères/,
  );
  await expect(page.getByLabel("Durée en jours")).toHaveAccessibleDescription(
    /La durée doit être d’au plus 90 jours/,
  );
  // What was typed is still there.
  await expect(title).toHaveValue("Court");
  await expect(page.getByLabel("Texte complet")).toHaveValue(body);
  await expectNoAccessibilityProblemsInBothThemes(page);
});
