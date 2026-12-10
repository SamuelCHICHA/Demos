import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// Mailpit catches the emails the app sends; its API lets tests read them.
const mailpit = process.env.MAILPIT_URL ?? "http://localhost:8025";

/** Waits for the sign-in email sent to `email` and returns its code. */
async function readCode(page: Page, email: string) {
  let code = "";
  await expect
    .poll(
      async () => {
        const response = await page.request.get(
          `${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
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
  const email = `camille.${testInfo.project.name}.${Date.now()}@exemple.fr`;

  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();

  const codeField = page.getByLabel("Code reçu par e-mail");
  await expect(codeField).toBeFocused();
  await expect(page.getByRole("status")).toContainText(email);
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(scan.violations).toEqual([]);

  const code = await readCode(page, email);

  // A wrong code is refused with a clear message.
  const wrongCode = code === "000000" ? "111111" : "000000";
  await codeField.fill(wrongCode);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Ce code est incorrect" }),
  ).toBeVisible();

  await page.getByLabel("Code reçu par e-mail").fill(code);
  await page.getByRole("button", { name: "Se connecter" }).click();

  await expect(page).toHaveURL(/\/compte$/);
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByRole("link", { name: "Mon compte" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Se connecter" })).toBeVisible();
});
