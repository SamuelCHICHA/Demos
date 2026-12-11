import { expect, test } from "@playwright/test";

import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

test("people discuss a proposal, reply and mark helpful comments", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  const title = `Plus de toilettes publiques gratuites ${testInfo.project.name}`;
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

  // A visitor reads the discussion and is asked to sign in.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(proposalUrl);
  const visitorDiscussion = visitor.getByRole("region", { name: "Discussion" });
  await expect(visitorDiscussion).toContainText("Aucun commentaire");
  await expect(
    visitorDiscussion.getByRole("link", { name: "Se connecter" }),
  ).toBeVisible();
  await visitorContext.close();

  // The author comments.
  const discussion = page.getByRole("region", { name: "Discussion" });
  await discussion
    .getByLabel("Votre commentaire")
    .fill("Les horaires d’ouverture comptent autant que le nombre.");
  await discussion
    .getByRole("button", { name: "Publier le commentaire" })
    .click();
  await expect(discussion.getByLabel("Votre commentaire")).toHaveValue("");
  const authorComment = discussion
    .getByRole("listitem")
    .filter({ hasText: "Les horaires d’ouverture" });
  await expect(authorComment).toBeVisible();
  // Nobody can find their own comment helpful.
  await expect(
    authorComment.getByRole("button", { name: /^Utile/ }),
  ).toHaveCount(0);

  // Someone from Lyon takes part too: the debate is open to everyone.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signUpWithPhone(other, `lyon.${uniqueEmail(testInfo)}`);
  await chooseCommune(other, "Lyon", /^Lyon Rhône/);
  await other.goto(proposalUrl);
  const otherDiscussion = other.getByRole("region", { name: "Discussion" });
  const comment = otherDiscussion
    .getByRole("listitem")
    .filter({ hasText: "Les horaires d’ouverture" });
  const helpful = comment.getByRole("button", { name: /^Utile/ });
  await expect(helpful).toHaveAttribute("aria-pressed", "false");
  await helpful.click();
  await expect(helpful).toHaveAttribute("aria-pressed", "true");
  await expect(helpful).toHaveAccessibleName(
    "Utile, 1 personne l’a trouvé utile",
  );

  await comment.getByText(/^Répondre à/).click();
  await comment
    .getByLabel("Votre réponse")
    .fill("D’accord, surtout la nuit et le week-end.");
  await comment.getByRole("button", { name: "Publier la réponse" }).click();
  await expect(comment).toContainText("surtout la nuit");
  await expectNoAccessibilityProblemsInBothThemes(other);
  await otherContext.close();

  // The author deletes their comment: the reply stays.
  await page.reload();
  await expect(authorComment).toContainText("1 personne l’a trouvé utile");
  await authorComment.getByText("Supprimer", { exact: true }).click();
  await authorComment.getByRole("button", { name: "Oui, supprimer" }).click();
  const deleted = discussion
    .getByRole("listitem")
    .filter({ hasText: "Commentaire supprimé par son auteur." });
  await expect(deleted).toBeVisible();
  await expect(deleted).toContainText("surtout la nuit");
  await expect(discussion).not.toContainText("Les horaires d’ouverture");
});
