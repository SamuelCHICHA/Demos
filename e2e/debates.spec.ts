import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { moveDebate } from "./database";
import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

/** A date a few days ahead, as a `datetime-local` value. */
function inDays(days: number) {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.toISOString().slice(0, 10)}T18:30`;
}

test("a live debate shows messages and images as they are sent", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  const title = `Des fontaines dans les squares ${testInfo.project.name}`;
  await writeDraft(page, { title, level: "Paris (commune)" });
  await page
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("link", { name: /^Relire et publier/ })
    .click();
  await page.getByLabel("J’ai relu ma proposition et je comprends").check();
  await page.getByRole("button", { name: "Publier la proposition" }).click();
  await expect(page.getByText("Ceci est un aperçu")).toBeHidden();

  // The author schedules a debate.
  const debates = page.getByRole("region", { name: "Débats en direct" });
  await expect(debates).toContainText("Aucun débat programmé");
  await debates.getByRole("link", { name: "Programmer un débat" }).click();
  await expect(page).toHaveTitle("Programmer un débat · Demos");
  await page.getByLabel("Sujet du débat").fill("Où installer les fontaines");
  await page.getByLabel("Date et heure de début").fill(inDays(2));
  await page
    .getByRole("combobox", { name: "Durée" })
    .selectOption({ label: "1 heure 30" });
  await expectNoAccessibilityProblemsInBothThemes(page);
  await page.getByRole("button", { name: "Programmer le débat" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "programmé" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Où installer les fontaines · Demos");
  await expect(page.getByText("Débats en direct · À venir")).toBeVisible();
  await expect(page.getByText(/Le débat commencera le/)).toBeVisible();
  await expectNoAccessibilityProblemsInBothThemes(page);
  const debateUrl = page.url().replace(/\?.*$/, "");
  const debateId = Number(debateUrl.split("/").at(-1));

  // It starts.
  await moveDebate(debateId);
  await page.goto(debateUrl);
  await expect(page.getByText("Débats en direct · En direct")).toBeVisible();
  const log = page.getByRole("log", { name: "Messages du débat" });
  await expect(log).toContainText("Aucun message");

  // Someone else joins and sees the author's message arrive.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signUpWithPhone(other, `autre.${uniqueEmail(testInfo)}`);
  await other.goto(debateUrl);
  const otherLog = other.getByRole("log", { name: "Messages du débat" });
  await expect(otherLog).toContainText("Aucun message");

  await page.getByLabel("Votre message").fill("Bienvenue à toutes et à tous !");
  await page.getByLabel("Votre message").press("Enter");
  await expect(otherLog).toContainText("Bienvenue à toutes et à tous !");
  await expect(log).toContainText("Bienvenue à toutes et à tous !");
  await expect(page.getByLabel("Votre message")).toHaveValue("");

  // A file that isn't an image is refused.
  await other.getByLabel("Ajouter une image (facultatif)").setInputFiles({
    name: "plan.png",
    mimeType: "image/png",
    buffer: Buffer.from("ceci n’est pas une image"),
  });
  await other.getByLabel("Décrivez l’image").fill("Un plan du square");
  await other.getByRole("button", { name: "Envoyer" }).click();
  await expect(
    other.getByText("Ce fichier n’est pas une image lisible"),
  ).toBeVisible();

  // An image, with its description, reaches the author live.
  const photo = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: "#4a8" },
  })
    .jpeg()
    .toBuffer();
  await other.getByLabel("Ajouter une image (facultatif)").setInputFiles({
    name: "square.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await other.getByLabel("Votre message").fill("Le coin près du kiosque.");
  await other.getByLabel("Décrivez l’image").fill("Un square avec un kiosque");
  await other.getByRole("button", { name: "Envoyer" }).click();

  const image = log.getByRole("img", { name: "Un square avec un kiosque" });
  await expect(image).toBeVisible();
  await expect(log).toContainText("Le coin près du kiosque.");
  expect(
    await image.evaluate((element: HTMLImageElement) => element.naturalWidth),
  ).toBe(1200);
  await expectNoAccessibilityProblemsInBothThemes(other);
  await otherContext.close();
  await expectNoAccessibilityProblemsInBothThemes(page);

  // Once over, the debate stays readable, without the form.
  await moveDebate(debateId, { ended: true });
  await page.reload();
  await expect(page.getByText("Ce débat est terminé")).toBeVisible();
  await expect(log).toContainText("Bienvenue à toutes et à tous !");
  await expect(page.getByLabel("Votre message")).toHaveCount(0);
});
