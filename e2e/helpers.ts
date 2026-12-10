import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

// Mailpit catches the emails, and the text messages, that the app sends.
const mailpit = process.env.MAILPIT_URL ?? "http://localhost:8025";

/** Waits for the latest message sent to `to` and returns its 6-digit code. */
export async function readCode(page: Page, to: string) {
  let code = "";
  await expect
    .poll(
      async () => {
        const response = await page.request.get(
          `${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        const { messages } = (await response.json()) as {
          messages: { Subject: string }[];
        };
        code = messages[0]?.Subject.match(/^\d{6}/)?.[0] ?? "";
        return code;
      },
      { timeout: 10_000 },
    )
    .not.toBe("");
  return code;
}

/** A new email address for each test, so tests never share an account. */
export function uniqueEmail(testInfo: TestInfo) {
  return `camille.${testInfo.project.name}.${Date.now()}.${testInfo.workerIndex}@exemple.fr`;
}

/** A random French mobile number, written as people type it. */
export function randomMobile() {
  const digits = Array.from({ length: 8 }, () =>
    Math.floor(Math.random() * 10),
  ).join("");
  return `06${digits}`;
}

/** Where the text messages to a French mobile number end up in Mailpit. */
export function smsInbox(mobile: string) {
  return `33${mobile.slice(1)}@sms.localhost`;
}

/** Signs up with a code sent by email, which leads to the phone page. */
export async function signUp(page: Page, email: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();
  await page
    .getByLabel("Code reçu par e-mail")
    .fill(await readCode(page, email));
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/compte\/telephone$/);
}

/** Checks the page against WCAG 2.2 A and AA, which RGAA 4 is based on. */
export async function expectNoAccessibilityProblems(
  page: Page,
  { disableRules = [] as string[] } = {},
) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .disableRules(disableRules)
    .analyze();
  expect(results.violations).toEqual([]);
}

/** Signs up and confirms a new phone number, which leads to the profile. */
export async function signUpWithPhone(page: Page, email: string) {
  await signUp(page, email);
  const mobile = randomMobile();
  await page.getByLabel("Numéro de téléphone mobile").fill(mobile);
  await page.getByRole("button", { name: "Recevoir un code par SMS" }).click();
  await page
    .getByLabel("Code reçu par SMS")
    .fill(await readCode(page, smsInbox(mobile)));
  await page.getByRole("button", { name: "Confirmer le numéro" }).click();
  await expect(page).toHaveURL(/\/compte\/profil$/);
}
