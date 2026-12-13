import { expect, test } from "@playwright/test";

import { makeModerator } from "./database";
import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

test("people report content, a moderator removes it, the log says why", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  // The local database keeps earlier runs: tell this one apart.
  const run = `${testInfo.project.name} ${Date.now()}`;
  // An author publishes a proposal and a rude comment.
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  const title = `Des fontaines dans chaque square ${run}`;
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
  const discussion = page.getByRole("region", { name: "Discussion" });
  const rude = `Ceux qui sont contre sont des imbéciles ${run}.`;
  await discussion.getByLabel("Votre commentaire").fill(rude);
  await discussion
    .getByRole("button", { name: "Publier le commentaire" })
    .click();
  await expect(
    discussion.getByRole("listitem").filter({ hasText: rude }),
  ).toBeVisible();

  // Someone reports it.
  const reporterContext = await browser.newContext();
  const reporter = await reporterContext.newPage();
  await signUpWithPhone(reporter, `signale.${uniqueEmail(testInfo)}`);
  await reporter.goto(proposalUrl);
  await reporter
    .getByRole("region", { name: "Discussion" })
    .getByRole("listitem")
    .filter({ hasText: rude })
    .getByRole("link", { name: "Signaler ce commentaire" })
    .click();
  await expect(reporter).toHaveTitle(/^Signaler un contenu/);
  await expect(reporter.getByRole("blockquote")).toHaveText(rude);
  await expect(
    reporter.getByRole("radio", { name: /Sourcez vos affirmations/ }),
  ).toHaveCount(0);
  await expectNoAccessibilityProblemsInBothThemes(reporter);
  await reporter.getByRole("radio", { name: "1. Pas d’insultes" }).check();
  await reporter
    .getByLabel("Précisions (facultatif)")
    .fill("Insulte les personnes qui ne sont pas d’accord.");
  await reporter
    .getByRole("button", { name: "Envoyer le signalement" })
    .click();
  await expect(reporter.getByRole("status")).toContainText(
    "Merci, votre signalement est transmis aux modérateurs.",
  );
  await reporterContext.close();

  // A moderator of Paris removes it, citing the rule.
  const moderatorContext = await browser.newContext();
  const moderator = await moderatorContext.newPage();
  const moderatorEmail = `moderateur.${uniqueEmail(testInfo)}`;
  await signUpWithPhone(moderator, moderatorEmail);
  await moderator.goto("/moderation");
  await expect(moderator.getByText("réservée aux modérateurs")).toBeVisible();
  await makeModerator(moderatorEmail, "commune:75056");
  await moderator.reload();
  const item = moderator.getByRole("article").filter({ hasText: rude });
  await expect(item).toContainText("Règle 1 : Pas d’insultes (1 signalement)");
  await expect(item).toContainText("Insulte les personnes");
  await expectNoAccessibilityProblemsInBothThemes(moderator);
  await item.getByRole("radio", { name: "Retirer le contenu" }).check();
  await expect(item.getByLabel("Règle appliquée")).toHaveValue("1");
  const reason = `Insulte envers les opposants ${run}.`;
  await item.getByLabel("Raison, publiée dans le journal").fill(reason);
  await item.getByRole("button", { name: "Enregistrer la décision" }).click();
  await expect(
    moderator.getByRole("article").filter({ hasText: rude }),
  ).toHaveCount(0);
  await moderatorContext.close();

  // The comment is gone; the public log explains why, without repeating it.
  await page.goto(proposalUrl);
  await expect(discussion).not.toContainText(rude);
  await page.getByRole("link", { name: "Journal de modération" }).click();
  const entry = page.getByRole("listitem").filter({ hasText: reason });
  await expect(entry).toContainText("Retiré : Commentaire sur");
  await expect(entry).toContainText("Règle 1 : Pas d’insultes");
  await expect(entry.getByRole("link", { name: title })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(rude);
  await expectNoAccessibilityProblemsInBothThemes(page);

  // The author contests the decision before a panel of moderators.
  await entry.getByRole("link", { name: /^Détails et contestation/ }).click();
  await expect(page).toHaveTitle(/^Décision de modération n°/);
  await expect(page.getByRole("main")).toContainText(
    "Cette décision n’a pas été contestée.",
  );
  await page
    .getByLabel("Pourquoi contestez-vous cette décision ?")
    .fill("Je critiquais une position, pas des personnes.");
  await page.getByRole("button", { name: "Contester la décision" }).click();
  await expect(page.getByRole("main")).toContainText(
    /Contestée le .* examine la décision/,
  );
  await expect(
    page.getByRole("button", { name: "Contester la décision" }),
  ).toHaveCount(0);
  await expectNoAccessibilityProblemsInBothThemes(page);
  await page.goto("/moderation/log");
  await expect(
    page.getByRole("listitem").filter({ hasText: reason }),
  ).toContainText("Contestée");
});
