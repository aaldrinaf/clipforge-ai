import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const root = join(import.meta.dirname, "..");

// Runs the built web app and the real worker against the local Supabase.
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  outputDir: "test-results",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    actionTimeout: 10_000,
    ...devices["Desktop Chrome"],
    // Google Chrome, because Playwright's own Chromium can't play H.264 video.
    channel: "chrome",
  },
  webServer: [
    { command: "npm run start -w web", cwd: root, url: "http://localhost:3000", reuseExistingServer: true },
    { command: "npm run start -w worker", cwd: root, wait: { stdout: /worker_ready/ } },
  ],
});
