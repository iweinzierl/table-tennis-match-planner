import { defineConfig, devices } from "@playwright/test";

// Tests run against the real server binary with the embedded frontend.
// DATABASE_URL must point to a PostgreSQL database; build with `make build`.
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:8099", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 7"] },
  ],
  webServer: {
    command: "../bin/spinplan",
    env: { PORT: "8099" },
    url: "http://localhost:8099/api/health",
    reuseExistingServer: false,
  },
});
