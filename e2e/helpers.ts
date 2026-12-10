import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

// Mailpit catches the emails, and the text messages, that the app sends.
const mailpit = process.env.MAILPIT_URL ?? "http://localhost:8025";

/**
 * Waits for the latest message sent to `to` and returns its 6-digit code.
 * Pass the code read before to wait for a newer message instead.
 */
export async function readCode(page: Page, to: string, previous?: string) {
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
    .not.toMatch(previous ? new RegExp(`^(|${previous})$`) : /^$/);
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
  await page.goto("/sign-in");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();
  await page
    .getByLabel("Code reçu par e-mail")
    .fill(await readCode(page, email));
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/account\/phone$/);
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
  await expect(page).toHaveURL(/\/account\/profile$/);
}

/** Checks the page in dark mode, then in light mode. */
export async function expectNoAccessibilityProblemsInBothThemes(page: Page) {
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expectNoAccessibilityProblems(page);
  }
}

/**
 * On the profile page, searches for `search` and picks the commune whose
 * suggestion matches `option`, which must come first in the list.
 */
export async function chooseCommune(
  page: Page,
  search: string,
  option: RegExp,
) {
  const commune = page.getByRole("combobox", {
    name: "Commune où vous habitez",
  });
  // Text typed before the page has fully loaded isn't searched for, so try
  // again until the suggestions for the whole search show up.
  await expect(async () => {
    await commune.fill("");
    await commune.pressSequentially(search);
    await expect(page.getByRole("option").first()).toHaveAccessibleName(
      option,
      { timeout: 2_000 },
    );
  }).toPass();
  // The keyboard works the same on every screen size in tests; see
  // profile.spec.ts for why the phone project can't tap the list.
  await commune.press("ArrowDown");
  await commune.press("Enter");
  await page.getByRole("button", { name: "Enregistrer la commune" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Votre commune est enregistrée." }),
  ).toBeVisible();
}

/** On the new proposal page, fills in a complete draft and saves it. */
export async function writeDraft(
  page: Page,
  { title, level }: { title: string; level: string },
) {
  await page.goto("/proposals/new");
  await page.getByLabel("Titre").fill(title);
  await page
    .getByLabel("Objectif")
    .fill("Permettre à tout le monde de boire gratuitement pendant l’été.");
  await page
    .getByLabel("Texte complet")
    .fill(
      "Installer au moins une fontaine à eau potable dans chaque parc et jardin public, en commençant par les quartiers où il fait le plus chaud l’été.\n\nEntretenir les fontaines toute l’année.",
    );
  await page.getByRole("group", { name: "Niveau" }).getByLabel(level).check();
  await page.getByLabel("Thème").selectOption("Environnement et climat");
  await page.getByLabel("Durée en jours").fill("21");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Votre brouillon est enregistré.",
  );
}
