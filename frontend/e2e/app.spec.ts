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
  await page.getByRole("link", { name: "Mannschaft einrichten" }).click();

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

/** Sets up a team quickly through the API. Players start without a response. */
async function createTeam(page: Page, players: string[]) {
  const sections = {
    team: { name: "TTC Musterstadt", league: "Bezirksliga", lineupSize: 4 },
    players: players.map((name, index) => ({ name, ttr: 1700 - index * 50 })),
    "half-season": {
      name: "Rückrunde 2026/27",
      startsOn: "2027-01-04",
      endsOn: "2027-04-30",
      weekdays: [1, 3, 5],
      blockedPeriods: [
        { name: "Osterferien", startsOn: "2027-03-22", endsOn: "2027-04-02" },
      ],
    },
  };
  for (const [section, data] of Object.entries(sections)) {
    const status = await page.evaluate(
      async ([path, body]) =>
        (await fetch(path as string, { method: "PUT", body })).status,
      [`/api/setup/${section}`, JSON.stringify(data)],
    );
    expect(status).toBe(200);
  }
}

test("a player reports dates and the coach sees them", async ({
  page,
  browser,
}, testInfo) => {
  const problems = watchProblems(page);
  await login(page, createCoach());
  await expect(page.getByText("Trage zuerst deine Spieler")).toBeVisible();
  await createTeam(page, ["Ada Beispiel", "Ben Muster", "Cem Probe"]);
  await page.reload();
  await expect(page.getByText("0 von 3 Spielern")).toBeVisible();

  const ada = page.getByRole("listitem", { name: "Ada Beispiel" });
  await ada.getByRole("button", { name: "Link erstellen" }).click();
  const link = await ada.getByLabel("Persönlicher Link").inputValue();

  // The player has another device and is not logged in.
  const { userAgent, viewport, isMobile, hasTouch } = testInfo.project.use;
  const context = await browser.newContext({
    userAgent,
    viewport,
    isMobile,
    hasTouch,
  });
  const phone = await context.newPage();
  const phoneProblems = watchProblems(phone);
  await phone.goto(link);
  await expect(
    phone.getByRole("heading", { name: "Hallo Ada Beispiel" }),
  ).toBeVisible();
  await expect(phone.getByText("Ben Muster")).toHaveCount(0);
  const days = phone.getByRole("region", { name: "Spieltage" });
  await days.getByRole("button", { name: "Montag, 11. Januar" }).click();
  await phone.getByRole("button", { name: "Alle Freitage" }).click();
  await days.getByRole("button", { name: "Freitag, 15. Januar" }).click();
  await phone.getByLabel("Notiz").fill("mittwochs erst ab 20 Uhr");
  await expectNoHorizontalScrolling(phone);
  await phone.getByRole("button", { name: "Speichern" }).click();
  await expect(phone.getByRole("status")).toHaveText("Gespeichert");
  await phone.reload();
  await expect(
    days.getByRole("button", { name: "Montag, 11. Januar: Nicht möglich" }),
  ).toBeVisible();
  await phone.screenshot({ path: testInfo.outputPath("player.png") });
  expect(phoneProblems).toEqual([]);
  await context.close();

  const ben = page.getByRole("listitem", { name: "Ben Muster" });
  await ben.getByRole("link", { name: "Termine eintragen" }).click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("status")).toHaveText("Gespeichert");
  await page.goBack();

  await expect(page.getByText("2 von 3 Spielern")).toBeVisible();
  await expect(ada.getByText("mittwochs erst ab 20 Uhr")).toBeVisible();
  await expect(ada.getByText(/Fehlt an \d+ von \d+ Spieltagen/)).toBeVisible();
  await expect(ben.getByText("Kann an allen Spieltagen")).toBeVisible();
  await expectNoHorizontalScrolling(page);
  await page.screenshot({
    path: testInfo.outputPath("responses.png"),
    fullPage: true,
  });
  expect(problems).toEqual([]);
});

test("match days are ranked by strength", async ({ page }, testInfo) => {
  const problems = watchProblems(page);
  await login(page, createCoach());
  await expect(page.getByText("Trage zuerst deine Spieler")).toBeVisible();
  const names = [
    "Lukas Weber",
    "Tobias Richter",
    "Marc Hofmann",
    "Jan Becker",
    "Felix Klein",
  ];
  await createTeam(page, names);
  // Lukas misses 4 January; too few are left on 6 January. Felix is silent.
  await page.evaluate(async () => {
    const { players } = await (await fetch("/api/availability")).json();
    const missing = [["2027-01-04", "2027-01-06"], ["2027-01-06"], [], []];
    for (const [index, unavailable] of missing.entries()) {
      await fetch(`/api/availability/${players[index].id}`, {
        method: "PUT",
        body: JSON.stringify({ note: "", unavailable }),
      });
    }
  });
  await page.getByRole("link", { name: "Spieltage" }).click();

  await expect(
    page.getByText("Noch nicht bestätigt: Felix Klein"),
  ).toBeVisible();
  const ranking = page.getByRole("region", { name: "45 Spieltage" });
  const rows = ranking.getByRole("button", { name: /KW/ });
  await expect(rows).toHaveCount(45);
  await expect(rows.first()).toContainText("1.625");
  await expect(rows.nth(43)).toContainText("4. Januar");
  await expect(rows.nth(43)).toContainText("Es fehlt: Lukas Weber");
  await expect(rows.nth(44)).toContainText("Nicht spielbar");
  await expectNoHorizontalScrolling(page);

  // The blocked holidays leave 15 Mondays and 15 Fridays.
  await page.getByText("Mo", { exact: true }).click();
  await page.getByText("Fr", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "30 Spieltage" }),
  ).toBeVisible();

  await page.getByLabel("Besetzung").selectOption("Mit Ausfällen");
  await expect(page.getByRole("heading", { name: "1 Spieltag" })).toBeVisible();
  // The same details are in the list or, on large screens, next to it.
  const lineup = page
    .getByRole("list", { name: "Aufstellung" })
    .filter({ visible: true });
  await expect(lineup).toHaveCount(1);
  await expect(lineup.getByRole("listitem").first()).toContainText("Fehlt");
  await expect(lineup.getByRole("listitem").last()).toContainText("Spielt");
  await expectNoHorizontalScrolling(page);
  await page.screenshot({
    path: testInfo.outputPath("strength.png"),
    fullPage: true,
  });
  expect(problems).toEqual([]);
});

test("the coach plans the league meeting", async ({ page }, testInfo) => {
  const problems = watchProblems(page);
  await login(page, createCoach());
  await expect(page.getByText("Trage zuerst deine Spieler")).toBeVisible();
  await createTeam(page, ["Ada Beispiel", "Ben Muster", "Cem Probe", "Dana X"]);

  await page.getByRole("link", { name: "Spieltage" }).click();
  await page
    .getByRole("button", { name: "Mi., 13. Januar für das Treffen merken" })
    .click();
  await page.getByLabel("Besetzung").selectOption("Gemerkt");
  await expect(page.getByRole("heading", { name: "1 Spieltag" })).toBeVisible();

  await page.getByRole("link", { name: "Treffen" }).click();
  const matches = page.getByRole("region", { name: "Spiele" });
  for (const [opponent, venue] of [
    ["SV Adler Neustadt", "Heim"],
    ["TTC Blau-Gold Linden", "Auswärts"],
  ] as const) {
    await matches.getByRole("button", { name: "Spiel hinzufügen" }).click();
    await matches.getByLabel("Gegner").fill(opponent);
    await matches.getByLabel("Spielort").selectOption(venue);
    await matches.getByRole("button", { name: "Spiel hinzufügen" }).click();
    await expect(matches.getByText(opponent)).toBeVisible();
  }

  // The same panel is in the list or, on large screens, next to it.
  const days = page
    .getByRole("list", { name: "Freie Spieltage" })
    .filter({ visible: true });
  await matches.getByRole("button", { name: /SV Adler/ }).click();
  await expect(days.getByRole("listitem").first()).toContainText("Gemerkt");
  await page.getByText("Mi", { exact: true }).filter({ visible: true }).click();
  await expect(days.getByText(/^(Mo|Fr)\.,/)).toHaveCount(0);
  await days
    .getByRole("button", { name: "Mi., 13. Januar vereinbaren" })
    .click();
  await expect(
    matches.getByRole("button", { name: /SV Adler.*13\. Januar/ }),
  ).toBeVisible();

  // The next open match follows, and the day is taken.
  await expect(matches.getByRole("button", { name: /Linden/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(
    days.getByRole("button", { name: "Mi., 13. Januar vereinbaren" }),
  ).toHaveCount(0);
  await expectNoHorizontalScrolling(page);

  await page.reload();
  await expect(page.getByText("1 von 2", { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("meeting.png"),
    fullPage: true,
  });
  expect(problems).toEqual([]);
});

test("dragging the mouse marks several days", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await login(page, createCoach());
  await expect(page.getByText("Trage zuerst deine Spieler")).toBeVisible();
  await createTeam(page, ["Ada Beispiel"]);
  await page.reload();
  await page.getByRole("link", { name: "Termine eintragen" }).click();

  const days = page.getByRole("region", { name: "Spieltage" });
  await days.getByRole("button", { name: "Montag, 4. Januar" }).hover();
  await page.mouse.down();
  await days.getByRole("button", { name: "Mittwoch, 6. Januar" }).hover();
  await days.getByRole("button", { name: "Freitag, 8. Januar" }).hover();
  await page.mouse.up();
  await expect(days.getByRole("button", { name: /Nicht möglich/ })).toHaveCount(
    3,
  );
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
