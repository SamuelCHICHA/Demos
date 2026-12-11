import { expect, test } from "@playwright/test";

import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

test("people add arguments for and against, with or without sources", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  const title = `Des cours d’école végétalisées ${testInfo.project.name}`;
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

  const section = page.getByRole("region", { name: "Arguments" });
  const pro = section.getByRole("region", { name: /^Pour/ });
  const con = section.getByRole("region", { name: /^Contre/ });
  await expect(pro.getByRole("heading")).toHaveText("Pour (0)");

  // An argument without a source is labelled.
  await section.getByText("Ajouter un argument").click();
  await section.getByRole("radio", { name: "Contre" }).check();
  await section
    .getByLabel("L’argument, en une phrase")
    .fill("L’entretien coûtera cher aux écoles");
  await section
    .getByLabel("Explication")
    .fill("Les plantes demandent de l’arrosage et du personnel, même l’été.");
  await section.getByRole("button", { name: "Publier l’argument" }).click();
  const mine = con
    .getByRole("listitem")
    .filter({ hasText: "L’entretien coûtera cher" });
  await expect(mine).toContainText("Source nécessaire");

  // Its author adds a source later: the label goes.
  await mine.getByText("Ajouter ou modifier les sources").click();
  await mine
    .getByLabel("Sources, une par ligne")
    .fill("https://www.paris.fr/pages/les-cours-oasis-7389");
  await mine.getByRole("button", { name: "Enregistrer les sources" }).click();
  await expect(mine.getByRole("link", { name: "paris.fr" })).toBeVisible();
  await expect(mine).not.toContainText("Source nécessaire");

  // Someone else argues for, and finds the other side convincing.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signUpWithPhone(other, `autre.${uniqueEmail(testInfo)}`);
  await other.goto(proposalUrl);
  const otherSection = other.getByRole("region", { name: "Arguments" });
  await otherSection.getByText("Ajouter un argument").click();
  await otherSection.getByRole("radio", { name: "Pour" }).check();
  await otherSection
    .getByLabel("L’argument, en une phrase")
    .fill("Les cours végétalisées sont plus fraîches l’été");
  await otherSection
    .getByLabel("Explication")
    .fill("La terre et les arbres gardent moins la chaleur que le bitume.");
  await otherSection.getByLabel("Sources (facultatif)").fill("pas un lien");
  await otherSection
    .getByRole("button", { name: "Publier l’argument" })
    .click();
  await expect(
    otherSection.getByText("Chaque source doit être un lien complet"),
  ).toBeVisible();
  await expect(otherSection.getByLabel("Sources (facultatif)")).toBeFocused();
  await otherSection
    .getByLabel("Sources (facultatif)")
    .fill("https://www.ademe.fr/");
  await otherSection
    .getByRole("button", { name: "Publier l’argument" })
    .click();
  const otherPro = otherSection.getByRole("region", { name: /^Pour/ });
  await expect(otherPro.getByRole("heading")).toHaveText("Pour (1)");
  await expect(otherPro.getByRole("link", { name: "ademe.fr" })).toBeVisible();

  const convincing = otherSection
    .getByRole("region", { name: /^Contre/ })
    .getByRole("button", { name: /^Convaincant/ });
  await convincing.click();
  await expect(convincing).toHaveAttribute("aria-pressed", "true");
  await expectNoAccessibilityProblemsInBothThemes(other);
  await otherContext.close();

  await page.reload();
  await expect(mine).toContainText("1 personne l’a trouvé convaincant");
  await expectNoAccessibilityProblemsInBothThemes(page);
});
