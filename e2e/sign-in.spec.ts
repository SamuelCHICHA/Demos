import { expect, test } from "@playwright/test";

import {
  expectNoAccessibilityProblems,
  readCode,
  uniqueEmail,
} from "./helpers";

test("visitors are asked to sign in before seeing their account", async ({
  page,
}) => {
  await page.goto("/compte");

  await expect(page).toHaveURL(/\/connexion$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Se connecter" }),
  ).toBeVisible();
});

test("someone can sign up, sign in with a code and sign out", async ({
  page,
}, testInfo) => {
  const email = uniqueEmail(testInfo);

  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();

  const codeField = page.getByLabel("Code reçu par e-mail");
  await expect(codeField).toBeFocused();
  await expect(page.getByRole("status")).toContainText(email);
  await expectNoAccessibilityProblems(page);

  const code = await readCode(page, email);

  // A wrong code is refused with a clear message.
  await codeField.fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Ce code est incorrect" }),
  ).toBeVisible();

  await page.getByLabel("Code reçu par e-mail").fill(code);
  await page.getByRole("button", { name: "Se connecter" }).click();

  // New accounts are asked to confirm a phone number first.
  await expect(page).toHaveURL(/\/compte\/telephone$/);

  await page.getByRole("link", { name: "Mon compte" }).click();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByRole("link", { name: "Mon compte" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
});
