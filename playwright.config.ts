import { defineConfig, devices } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  // Tests run against the production build, like real visitors see it.
  webServer: {
    command: `pnpm start --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    env: {
      BETTER_AUTH_URL: `http://localhost:${port}`,
      SMS_TRANSPORT: "mailpit",
      // Every test visitor shares one IP address.
      RATE_LIMIT_BY_IP: "off",
    },
    timeout: 60_000,
  },
});
