import { expect, test } from "@playwright/test";

test("the app loads and reaches the database", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.hostname !== "localhost") {
      externalRequests.push(request.url());
    }
  });

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText(
    "App und Datenbank sind erreichbar",
  );
  await page.evaluate(() => document.fonts.ready);
  expect(problems).toEqual([]);
  expect(externalRequests).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
