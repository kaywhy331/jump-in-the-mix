import { defineConfig, devices, type ReporterDescription } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const capture = process.env.PLAYWRIGHT_CAPTURE !== "off";
const reporter: ReporterDescription[] = [
  [process.env.CI ? "line" : "list"],
  ["html", { outputFolder: "playwright-report", open: "never" }]
];
if (process.env.GITHUB_ACTIONS) reporter.push(["github"]);
// CI splits the browser suite across parallel jobs. Each job names its part here, so
// the suite's command stays the same everywhere, and writes a blob report
// (blob-report/report-<n>.zip) that the workflow's last browser job merges.
const shardTotal = Number(process.env.PLAYWRIGHT_SHARD_TOTAL ?? 0);
const shard = shardTotal > 1 ? { total: shardTotal, current: Number(process.env.PLAYWRIGHT_SHARD_INDEX) } : null;
if (shard) reporter.push(["blob"]);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results",
  snapshotPathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}{-projectName}{ext}",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // The browser journeys intentionally share seeded accounts and database state.
  // Serial execution prevents login rate-limit and MFA enrollment races locally
  // as well as in CI.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  shard,
  reporter,
  use: {
    baseURL,
    trace: capture ? "retain-on-failure" : "off",
    screenshot: capture ? "only-on-failure" : "off",
    video: capture ? "retain-on-failure" : "off"
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] }
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] }
    }
  ],
  webServer: {
    command: process.env.PLAYWRIGHT_WEB_SERVER_COMMAND ?? "npm run dev",
    url: `${baseURL}/login`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    stderr: "pipe"
  }
});
