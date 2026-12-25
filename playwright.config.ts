import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:3100";

// Runs against the production build, so run `npm run build` first.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: url },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm run start -- --port 3100", url },
});
