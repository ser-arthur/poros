import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3300);

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 30_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 } } },
    ...(process.env.ALL_BROWSERS
      ? [
          { name: "firefox", testMatch: /reproducibility\.spec\.ts/, use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 1000 } } },
          { name: "webkit", testMatch: /reproducibility\.spec\.ts/, use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 1000 } } },
        ]
      : []),
  ],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
