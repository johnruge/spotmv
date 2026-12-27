import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:3100";

// Runs against the production build, so run `npm run build` first.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: url,
    // Tests stay on this computer, whatever a page links to.
    launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: "npm run start -- --port 3100", url, env: { SPOTIFY_CLIENT_ID: "", SPOTIPY_CLIENT_ID: "" } },
    {
      // A copy with its own Spotify app, except that Spotify is the one in fake-spotify.mjs.
      command:
        "node --import ./e2e/fake-spotify.mjs node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3101",
      url: "http://127.0.0.1:3101",
      env: { SPOTIFY_CLIENT_ID: "invented", SPOTMV_DIR: "test-results/connected" },
      reuseExistingServer: false,
    },
  ],
});
