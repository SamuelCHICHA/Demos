import { expect, test } from "@playwright/test";

import {
  endFinalVote,
  qualifySubtext,
  startCoWriting,
  startFinalVote,
} from "./database";
import {
  chooseCommune,
  expectNoAccessibilityProblemsInBothThemes,
  signUpWithPhone,
  uniqueEmail,
  writeDraft,
} from "./helpers";

const RECEIPT = /[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/;

test("people vote on an amendment, then on the final text, in secret", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  // The author writes, publishes and files an amendment.
  await signUpWithPhone(page, uniqueEmail(testInfo));
  await chooseCommune(page, "Paris", /^Paris Paris/);
  const title = `Des bancs dans chaque rue ${testInfo.project.name}`;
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
  await expect(page.getByRole("region", { name: "Vote final" })).toContainText(
    "Le vote final ouvrira le",
  );

  await startCoWriting(proposalId);
  await page.goto(`${proposalUrl}/subtexts/new`);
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
  await expect(page).toHaveTitle(/^Amendement · Des bancs/);
  const subtextUrl = page.url().replace(/\?.*$/, "");
  const vote = page.getByRole("region", { name: "Vote sur cet amendement" });
  await expect(vote).toContainText(
    "Si cet amendement réunit assez de soutiens",
  );

  // It gathers its co-signers: someone from elsewhere can't vote yet.
  await qualifySubtext(Number(subtextUrl.split("/").pop()));
  const voterContext = await browser.newContext();
  const voter = await voterContext.newPage();
  await signUpWithPhone(voter, `votant.${uniqueEmail(testInfo)}`);
  await voter.goto(subtextUrl);
  const voterVote = voter.getByRole("region", {
    name: "Vote sur cet amendement",
  });
  await expect(voterVote).toContainText("Seules les personnes qui habitent");
  await voterVote.getByRole("link", { name: "Choisir ma commune" }).click();
  await chooseCommune(voter, "Paris", /^Paris Paris/);
  await voter.goto(subtextUrl);

  // A first vote, with its verification code.
  await expect(voterVote).toContainText("Personne n’a encore voté.");
  await voterVote.getByRole("radio", { name: "Pour" }).check();
  await voterVote.getByRole("button", { name: "Voter" }).click();
  const saved = voterVote.getByRole("status");
  await expect(saved).toContainText("Votre vote est enregistré.");
  await expect(saved).toContainText(RECEIPT);
  const firstCode = (await saved.textContent())!.match(RECEIPT)![0];
  await expect(voterVote).toContainText("1 personne a voté.");
  await expectNoAccessibilityProblemsInBothThemes(voter);

  // Changing it gives a new code; the count stays at one.
  await voter.reload();
  await expect(
    voterVote.getByRole("group", {
      name: "Votre vote (vous avez voté « Pour »)",
    }),
  ).toBeVisible();
  await expect(voterVote.getByRole("radio", { name: "Pour" })).toBeChecked();
  const change = voterVote.getByRole("button", { name: "Changer mon vote" });
  await expect(change).toBeDisabled();
  await voterVote.getByRole("radio", { name: "Contre" }).check();
  await change.click();
  await expect(saved).toContainText("Votre vote est changé.");
  await expect(saved).not.toContainText(firstCode);
  const subtextCode = (await saved.textContent())!.match(RECEIPT)![0];
  await expect(voterVote).toContainText("1 personne a voté.");

  // The final vote opens: the amendment's vote is closed and counted.
  await startFinalVote(proposalId);
  await voter.goto(proposalUrl);
  await expect(
    voter.getByRole("region", { name: "Amendements" }),
  ).toContainText("Rejeté : 0 pour, 1 contre, 0 abstention");
  const finalVote = voter.getByRole("region", { name: "Vote final" });
  await expect(finalVote).toContainText("Vous pouvez voter");
  await finalVote.getByRole("radio", { name: "Abstention" }).check();
  await finalVote.getByRole("button", { name: "Voter" }).click();
  await expect(finalVote.getByRole("status")).toContainText(RECEIPT);
  const finalCode = (await finalVote.getByRole("status").textContent())!.match(
    RECEIPT,
  )![0];
  await expectNoAccessibilityProblemsInBothThemes(voter);

  // The vote ends and the lifecycle engine freezes the results.
  await endFinalVote(proposalId);
  const lifecycle = await voter.request.post("/api/lifecycle", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  expect(lifecycle.ok()).toBe(true);
  await voter.goto(proposalUrl);
  await finalVote.getByRole("link", { name: "Voir les résultats" }).click();
  await expect(voter).toHaveTitle(/^Résultats · Des bancs/);
  const results = voter.getByRole("region", {
    name: "Vote final",
    exact: true,
  });
  await expect(results).toContainText("Proposition rejetée");
  await expect(
    results.getByRole("row", { name: /^Abstention 1 100/ }),
  ).toBeVisible();
  await expect(results).toContainText("Participation : 1 votant sur");
  await expect(
    voter.getByRole("region", { name: "Amendements" }),
  ).toContainText("Aucun amendement n’a été adopté.");
  await expect(
    voter.getByRole("region", { name: "Empreinte et données" }),
  ).toContainText(/[0-9a-f]{64}/);

  // Each code can be checked; an unknown one is not found.
  const check = voter.getByRole("region", { name: "Vérifier mon vote" });
  const code = check.getByLabel("Code de vérification");
  await code.fill(finalCode.toLowerCase());
  await check.getByRole("button", { name: "Vérifier" }).click();
  await expect(check.getByRole("status")).toHaveText(
    "Ce code a été compté dans le vote final.",
  );
  await code.fill(subtextCode);
  await check.getByRole("button", { name: "Vérifier" }).click();
  await expect(check.getByRole("status")).toHaveText(
    "Ce code a été compté dans le vote sur un amendement.",
  );
  await code.fill(firstCode);
  await check.getByRole("button", { name: "Vérifier" }).click();
  await expect(check.getByRole("status")).toContainText(
    "Ce code ne figure pas dans les résultats",
  );
  await expectNoAccessibilityProblemsInBothThemes(voter);

  const csv = await voter.request.get(
    `${proposalUrl}/results/export?format=csv`,
  );
  expect(await csv.text()).toContain(
    '"Vote final","Ensemble du territoire","0","0","1","Rejeté"',
  );
  const json = await (
    await voter.request.get(`${proposalUrl}/results/export?format=json`)
  ).json();
  expect(json.finalVote.receiptHashes).toHaveLength(1);
  await voterContext.close();

  await page.goto(subtextUrl);
  await expect(vote).toContainText("Le vote sur cet amendement est clos.");
  await expect(vote).toContainText("Rejeté : 0 pour, 1 contre");
});
