import { expect, type Page, test } from "@playwright/test";

import {
  expectNoAccessibilityProblems,
  randomMobile,
  readCode,
  signUp,
  smsInbox,
  uniqueEmail,
} from "./helpers";

async function requestCode(page: Page, mobile: string) {
  await page.getByLabel("Numéro de téléphone mobile").fill(mobile);
  await page.getByRole("button", { name: "Recevoir un code par SMS" }).click();
  await expect(page.getByLabel("Code reçu par SMS")).toBeFocused();
}

test("visitors are asked to sign in before confirming a phone", async ({
  page,
}) => {
  await page.goto("/compte/telephone");

  await expect(page).toHaveURL(/\/connexion$/);
});

test("a new account confirms its phone number with a code", async ({
  page,
}, testInfo) => {
  await signUp(page, uniqueEmail(testInfo));
  await expectNoAccessibilityProblems(page);

  // A number that cannot exist is refused before any SMS is sent.
  await page.getByLabel("Numéro de téléphone mobile").fill("06 12 34");
  await page.getByRole("button", { name: "Recevoir un code par SMS" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "n’est pas valide" }),
  ).toBeVisible();

  const mobile = randomMobile();
  await requestCode(page, mobile);
  await expectNoAccessibilityProblems(page);
  const code = await readCode(page, smsInbox(mobile));

  await page
    .getByLabel("Code reçu par SMS")
    .fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirmer le numéro" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Ce code est incorrect" }),
  ).toBeVisible();

  await page.getByLabel("Code reçu par SMS").fill(code);
  await page.getByRole("button", { name: "Confirmer le numéro" }).click();

  // Next step: choosing a commune.
  await expect(page).toHaveURL(/\/compte\/profil$/);
  await page.getByRole("link", { name: "Mon compte" }).click();
  const shown = mobile.replace(/(\d{2})(?=\d)/g, "$1 ");
  await expect(
    page.getByText(`Numéro de téléphone confirmé : ${shown}`),
  ).toBeVisible();

  // Once confirmed, the phone page sends people back to their account.
  await page.goto("/compte/telephone");
  await expect(page).toHaveURL(/\/compte$/);
});

test("a phone number can only belong to one account", async ({
  browser,
}, testInfo) => {
  const mobile = randomMobile();

  for (const [index, expected] of [
    [1, "confirmed"],
    [2, "taken"],
  ] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signUp(page, `${index}.${uniqueEmail(testInfo)}`);
    await requestCode(page, mobile);
    await page
      .getByLabel("Code reçu par SMS")
      .fill(await readCode(page, smsInbox(mobile)));
    await page.getByRole("button", { name: "Confirmer le numéro" }).click();

    if (expected === "confirmed") {
      await expect(page).toHaveURL(/\/compte\/profil$/);
    } else {
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: "déjà lié à un autre compte" }),
      ).toBeVisible();
    }
    await context.close();
  }
});
