import { expect, test } from "@playwright/test";

import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUp,
  signUpWithPhone,
  uniqueEmail,
} from "./helpers";

test("people apply to moderate and the team approves them", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  // Someone from Paris applies.
  const email = `candidat.${uniqueEmail(testInfo)}`;
  await signUpWithPhone(page, email);
  await chooseCommune(page, "Paris", /^Paris Paris/);
  await page.goto("/moderation/log");
  await page.getByRole("link", { name: "Devenir modérateur" }).click();
  await expect(page).toHaveTitle(/^Devenir modérateur/);
  await expect(page.getByRole("main")).toContainText(
    "Aucune pièce d’identité n’est envoyée ni conservée",
  );
  await expectNoAccessibilityProblemsInBothThemes(page);
  await page.getByLabel("Territoire à modérer").selectOption({
    label: "Paris (commune)",
  });
  await page
    .getByLabel("Pourquoi voulez-vous modérer ?")
    .fill("J’anime déjà des réunions de quartier et je connais bien Paris.");
  await page.getByLabel(/J’ai lu les règles de la communauté/).check();
  await page.getByRole("button", { name: "Envoyer ma candidature" }).click();
  // The page now says the application waits for the team.
  await expect(page.getByRole("main")).toContainText(
    "Votre candidature pour Paris est en attente.",
  );

  // Other people can't see the team's page.
  await page.goto("/admin/moderators");
  await expect(
    page.getByRole("heading", { level: 1, name: "Page introuvable" }),
  ).toBeVisible();

  // The team checks their identity, then approves.
  const teamContext = await browser.newContext();
  const team = await teamContext.newPage();
  // The team's address for this run (see playwright.config.ts).
  await signUp(
    team,
    `equipe.${process.env.E2E_RUN}.${testInfo.project.name}@exemple.test`,
  );
  await team.goto("/admin/moderators");
  await expect(team).toHaveTitle(/^Candidatures de modérateurs/);
  const application = team.getByRole("article").filter({ hasText: email });
  await expect(application).toContainText("Paris (commune)");
  await expectNoAccessibilityProblemsInBothThemes(team);
  await application.getByRole("button", { name: "Accepter" }).click();
  await expect(application.getByRole("alert")).toContainText(
    "Cochez la case pour confirmer la vérification d’identité.",
  );
  await application
    .getByLabel("J’ai vérifié l’identité de cette personne.")
    .check();
  await application.getByRole("button", { name: "Accepter" }).click();
  await expect(
    team.getByRole("article").filter({ hasText: email }),
  ).toHaveCount(0);
  await teamContext.close();

  // They are now a moderator of Paris.
  await page.goto("/moderation/apply");
  await expect(page.getByRole("main")).toContainText("Vous modérez : Paris.");
  await page
    .getByRole("link", { name: "Voir les signalements à traiter" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Espace modérateurs" }),
  ).toBeVisible();
});
