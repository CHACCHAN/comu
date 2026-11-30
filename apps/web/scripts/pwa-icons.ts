// PWA（ホーム画面に入れた comu）のアイコンを作る。絵を変えた時だけ、手で回す: bun run --filter '@comu/web' icons
// 絵は public/favicon.svg と、タブレットのアプリのアイコン（apps/tablet/android/.../ic_launcher_foreground.xml）と同じ
// （青い地に、3 つの声の点）。PNG にするのは、Playwright の Chromium（e2e と同じ物）。
import { chromium } from "@playwright/test";

const OUT = new URL("../public/icons/", import.meta.url).pathname;

/** 角の丸い板（favicon と同じ形）。まわりは透明。パソコン・ブラウザの一覧に出る。 */
const plate = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="9" fill="#1763d4" />
  <rect y="3" width="32" height="26" rx="9" fill="#2f7be6" />
  <circle cx="9" cy="16" r="2.8" fill="#ffc61a" />
  <circle cx="16" cy="16" r="2.8" fill="#ffc61a" opacity="0.75" />
  <circle cx="23" cy="16" r="2.8" fill="#ffc61a" opacity="0.5" />
</svg>`;

/**
 * 端まで青い四角（形は、入れた先が決める: Android は丸や角丸に切り抜き、iPhone は角を丸める）。
 * 点は、真ん中の安全な所（直径の 80% の円）に収める。タブレットのアプリのアイコンと同じ並び。
 */
const fullBleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
  <rect width="108" height="108" fill="#2f7be6" />
  <circle cx="39.6" cy="54" r="5.8" fill="#ffc61a" />
  <circle cx="54" cy="54" r="5.8" fill="#ffc61a" fill-opacity="0.75" />
  <circle cx="68.4" cy="54" r="5.8" fill="#ffc61a" fill-opacity="0.5" />
</svg>`;

const ICONS = [
  { name: "comu-192.png", svg: plate, size: 192 },
  { name: "comu-512.png", svg: plate, size: 512 },
  { name: "comu-maskable-512.png", svg: fullBleed, size: 512 },
  { name: "apple-touch-icon.png", svg: fullBleed, size: 180 },
];

const browser = await chromium.launch();
try {
  for (const icon of ICONS) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${icon.svg}`,
    );
    await page.screenshot({ path: `${OUT}${icon.name}`, omitBackground: true });
    await page.close();
    console.log(`作った: public/icons/${icon.name}（${icon.size}px）`);
  }
} finally {
  await browser.close();
}
