import { expect, test } from "@playwright/test";

import { startCoWriting } from "./database";
import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

test("citizens file competing subtexts on a point, and co-sign them", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  const title = `Des bancs à l’ombre près des écoles ${testInfo.project.name}`;
  await writeDraft(page, { title, level: "Paris (commune)" });
  await page
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("link", { name: /^Relire et publier/ })
    .click();
  await page.getByLabel("J’ai relu ma proposition et je comprends").check();
  await page.getByRole("button", { name: "Publier la proposition" }).click();
  await expect(page.getByText("Ceci est un aperçu")).toBeHidden();
  const proposalUrl = page.url();
  const proposalId = Number(proposalUrl.split("/").pop());

  // During framing, subtexts aren't open yet.
  const subtexts = page.getByRole("region", { name: "Amendements" });
  await expect(subtexts).toContainText("quand la proposition aura réuni");

  await startCoWriting(proposalId);
  await page.reload();
  await subtexts.getByRole("link", { name: "Proposer un amendement" }).click();
  await expect(page).toHaveTitle("Proposer un amendement · Demos");
  await expectNoAccessibilityProblemsInBothThemes(page);

  // A first subtext, on a new point.
  await page
    .getByLabel("Pourquoi cet amendement ?")
    .fill("Sans financement clair, la mesure ne sera jamais appliquée.");
  await page
    .getByLabel("Titre du nouveau point")
    .fill("Article 2 : financement");
  await page
    .getByLabel("Texte de l’amendement")
    .fill("Financer les bancs par le budget participatif de la ville.");
  await page.getByRole("button", { name: "Déposer l’amendement" }).click();

  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Votre amendement est déposé." }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/^Amendement · Des bancs/);
  await expect(page.getByText("Point : Article 2 : financement")).toBeVisible();
  const support = page.getByRole("region", { name: "Soutiens" });
  await expect(support).toContainText("Vous avez écrit cet amendement");
  await expectNoAccessibilityProblemsInBothThemes(page);

  // A neighbour files a competing subtext on the same point, and co-signs
  // the first one.
  const neighbourContext = await browser.newContext();
  const neighbour = await neighbourContext.newPage();
  await signUpWithPhone(neighbour, `voisin.${uniqueEmail(testInfo)}`);
  await chooseCommune(neighbour, "Paris", /^Paris Paris/);
  await neighbour.goto(`${proposalUrl}/subtexts/new`);
  await neighbour.getByLabel("Article 2 : financement").check();
  await expect(neighbour.getByLabel("Titre du nouveau point")).toBeHidden();
  await neighbour
    .getByLabel("Texte de l’amendement")
    .fill("Financer les bancs par le mécénat des entreprises du quartier.");
  await neighbour
    .getByLabel("Pourquoi cet amendement ?")
    .fill("Le budget de la ville a déjà beaucoup de priorités cette année.");
  await neighbour.getByRole("button", { name: "Déposer l’amendement" }).click();
  await expect(
    neighbour.getByRole("status").filter({ hasText: "est déposé" }),
  ).toBeVisible();

  await neighbour.goto(proposalUrl);
  const point = neighbour.getByRole("region", {
    name: "Point : Article 2 : financement",
  });
  await expect(point.getByRole("listitem")).toHaveCount(2);
  await point
    .getByRole("listitem")
    .filter({ hasText: "budget participatif" })
    .getByRole("link", { name: /^Lire l’amendement/ })
    .click();
  await neighbour
    .getByRole("button", { name: "Soutenir cet amendement" })
    .click();
  await expect(
    neighbour.getByRole("region", { name: "Soutiens" }),
  ).toContainText("1 soutien sur 25 nécessaires");

  // The most co-signed subtext comes first.
  await neighbour.goto(proposalUrl);
  await expect(point.getByRole("listitem").first()).toContainText(
    "budget participatif",
  );
  await expect(point.getByRole("listitem").first()).toContainText("1 soutien");
  await expectNoAccessibilityProblemsInBothThemes(neighbour);
  await neighbourContext.close();
});
