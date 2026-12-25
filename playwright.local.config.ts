import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { defineConfig, devices } from "@playwright/test";

/**
 * Write-path E2E: signs up, hosts, RSVPs, blocks, chats. It creates and
 * changes data, so it only ever runs against the app on a local Supabase
 * (`npm run db:start`), never production. The read-only production suite
 * is separate: e2e/ with playwright.config.ts.
 *
 *   npm run db:start && npm run build:test && npm run test:e2e:local
 */

// Keys of the local stack, written by scripts/test-db-env.mjs.
try {
  for (const line of readFileSync(".env.test.local", "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
} catch {
  // CI exports them instead.
}

const PORT = Number(process.env.E2E_LOCAL_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;

// The app under test gets the public URL and anon key only.
const appEnv: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  NEXT_PUBLIC_SITE_URL: baseURL,
};

export default defineConfig({
  testDir: "./e2e-local",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // No retries: a test that only passes on the second try is a flake to fix.
  retries: 0,
  // GitHub's runners have few cores; more workers than that causes timeouts.
  // Locally Playwright's default is half the cores. On a 4-core machine
  // that is 2 workers and a 265 s run; 4 workers finish in 179 s with the
  // same results. Capped at 4: one app server and one database serve them all.
  workers: process.env.CI ? 2 : Math.min(availableParallelism(), 4),
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    // Parties are created in the browser's zone; keep it fixed everywhere.
    timezoneId: "America/Detroit",
    locale: "en-US",
    // Only for machines whose Chromium isn't the build this Playwright
    // version downloads (set E2E_CHROMIUM_PATH to its binary).
    launchOptions: process.env.E2E_CHROMIUM_PATH
      ? { executablePath: process.env.E2E_CHROMIUM_PATH }
      : {},
  },
  projects: [
    // Chromium for both: one browser to install, and what most guests use.
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: appEnv,
  },
});
