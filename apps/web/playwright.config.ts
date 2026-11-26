import { defineConfig, devices } from "@playwright/test";
import { API_PORT, apiEnv, MEDIA_BROWSER_ARGS, ORIGIN, SUPPORT_URL, webEnv } from "./e2e/stack/env";

/**
 * e2e: 本物の api・PostgreSQL・Redis・LiveKit と、試験用の IdP を相手に、ブラウザで確かめる。
 * 通話は、Chromium の作り物のカメラとマイクで、本当に映像を送り合う。
 * 開発（`bun dev`）とは別のポート・別の DB（comu_e2e）・別の Redis（15 番）を使うので、同時に動かせる。
 * `e2e/design-preview/` は見た目を確かめる道具で、試験ではない（*.spec.ts を置かない）。
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  testIgnore: "design-preview/**",
  // 失敗した時の記録（trace・写真）。どちらも git には入れない
  outputDir: "./test-results",
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  // 全部の試験が 1 つの DB を使い、試験ごとに空にするので、並べて走らせない
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: ORIGIN,
    locale: "ja-JP",
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: MEDIA_BROWSER_ARGS },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      name: "support",
      command: "bun e2e/stack/support.ts",
      url: `${SUPPORT_URL}/ready`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "pipe",
    },
    {
      name: "api",
      command: "bun src/index.ts",
      cwd: "../api",
      env: apiEnv(process.env),
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      name: "web",
      command: "bun run dev",
      env: webEnv,
      url: ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
