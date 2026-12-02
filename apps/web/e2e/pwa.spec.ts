// PWA: comu を、スマホ・パソコンのホーム画面やアプリの一覧に、アプリとして入れられる。
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { ORIGIN } from "./stack/env";
import { expect, test } from "./support";

type ManifestIcon = { src: string; sizes: string; type: string; purpose?: string };

test("アプリとしての名前・開く所・アイコンが、manifest に書いてあり、アイコンは書いた大きさで取れる", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");

  const response = await page.request.get(href ?? "");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    name: "comu",
    short_name: "comu",
    lang: "ja",
    start_url: "/ui",
    scope: "/",
    display: "standalone",
  });

  const icons: ManifestIcon[] = manifest.icons;
  // Android は丸などに切り抜くので、端まで塗った物（maskable）も要る
  expect(icons.filter((icon) => icon.purpose !== "maskable").map((icon) => icon.sizes)).toEqual([
    "192x192",
    "512x512",
  ]);
  expect(icons.filter((icon) => icon.purpose === "maskable").map((icon) => icon.sizes)).toEqual([
    "512x512",
  ]);
  // iPhone の「ホーム画面に追加」は、manifest のアイコンでなく、apple-touch-icon を使う
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const icon of [...icons, { src: apple ?? "", sizes: "180x180", type: "image/png" }]) {
    const size = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, icon.src);
    expect(size, icon.src).toBe(icon.sizes);
  }
});

test("Chromium が、アプリとして入れられると判断する（入れられない訳が、1 つも無い）", async () => {
  // Playwright のいつもの窓は、シークレットの窓と同じ扱いで、入れられない。普通の窓（保存先のある窓）で開く。
  // 判断するのは、本物の Chromium（channel: "chromium"）。軽い headless shell は、判断しない（いつも「訳なし」と答える）
  const dir = await mkdtemp(join(tmpdir(), "comu-pwa-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chromium",
    baseURL: ORIGIN,
    locale: "ja-JP",
  });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
    const cdp = await context.newCDPSession(page);
    // manifest を読んだ上での判断であること
    await expect
      .poll(async () => (await cdp.send("Page.getAppManifest")).url)
      .toBe(`${ORIGIN}/manifest.webmanifest`);
    const { errors } = await cdp.send("Page.getAppManifest");
    expect(errors).toEqual([]);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors.map((error) => error.errorId)).toEqual([]);
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
});
