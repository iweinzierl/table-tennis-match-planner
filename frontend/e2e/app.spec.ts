import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";

const password = "correct horse battery";

/** Creates an account the same way as in production. */
function createCoach(): string {
  const email = `coach-${crypto.randomUUID()}@example.com`;
  execFileSync("../bin/spinplan", ["set-password", email], { input: password });
  return email;
}

/** Collects script errors and requests to other servers. */
function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.hostname !== "localhost") {
      problems.push(`external request to ${request.url()}`);
    }
  });
  return problems;
}

async function expectNoHorizontalScrolling(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function login(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
}

test("a coach sets up the team", async ({ page }, testInfo) => {
  const problems = watchProblems(page);
  const email = createCoach();
  await login(page, email);

  const team = page.getByRole("form", { name: "Mannschaft" });
  await team.getByLabel("Name").fill("TTC Musterstadt");
  await team.getByLabel("Liga").fill("Bezirksliga");
  await team.getByRole("button", { name: "Speichern" }).click();
  await expect(team.getByText("Gespeichert")).toBeVisible();

  const players = page.getByRole("form", { name: "Spieler" });
  for (const [index, [name, ttr]] of [
    ["Ada", "1700"],
    ["Ben", "1600"],
  ].entries()) {
    await players.getByRole("button", { name: "Spieler hinzufügen" }).click();
    await players
      .getByLabel("Name")
      .nth(index)
      .fill(name as string);
    await players
      .getByLabel("TTR")
      .nth(index)
      .fill(ttr as string);
  }
  await players.getByRole("button", { name: "Ben nach oben schieben" }).click();
  await players.getByRole("button", { name: "Speichern" }).click();
  await expect(players.getByText("Gespeichert")).toBeVisible();

  const halfSeason = page.getByRole("form", { name: "Halbserie" });
  await halfSeason.getByLabel("Bezeichnung").fill("Rückrunde 2026/27");
  await halfSeason.getByLabel("Erster Tag").fill("2027-01-04");
  await halfSeason.getByLabel("Letzter Tag").fill("2027-01-31");
  await halfSeason.getByText("Mo", { exact: true }).click();
  await halfSeason.getByText("Fr", { exact: true }).click();
  await halfSeason
    .getByRole("button", { name: "Sperrzeit hinzufügen" })
    .click();
  const blocked = halfSeason.getByRole("group", { name: "Sperrzeit 1" });
  await blocked.getByLabel("Anlass").fill("Hallensperre");
  await blocked.getByLabel("Erster Tag").fill("2027-01-08");
  await blocked.getByLabel("Letzter Tag").fill("2027-01-12");
  await halfSeason.getByRole("button", { name: "Speichern" }).click();
  await expect(halfSeason.getByText("6 mögliche Spieltage")).toBeVisible();

  await page.reload();
  await expect(team.getByLabel("Name")).toHaveValue("TTC Musterstadt");
  await expect(players.getByLabel("Name").first()).toHaveValue("Ben");
  await expect(blocked.getByLabel("Anlass")).toHaveValue("Hallensperre");
  await expect(halfSeason.getByLabel("Freitag")).toBeChecked();
  await expectNoHorizontalScrolling(page);
  await page.screenshot({
    path: testInfo.outputPath("setup.png"),
    fullPage: true,
  });

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page.getByLabel("E-Mail")).toBeVisible();
  await expectNoHorizontalScrolling(page);
  expect(problems).toEqual([]);
});

test("a wrong password is rejected", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("E-Mail").fill(createCoach());
  await page.getByLabel("Passwort").fill("wrong");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "E-Mail oder Passwort ist falsch.",
  );
});
