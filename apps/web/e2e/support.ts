// e2e の試験で使う道具。画面の操作は、人が見るもの（役割・ラベル・文字）で書く。
import { type Browser, test as base, expect, type Page } from "@playwright/test";
import { ORIGIN, SUPPORT_URL } from "./stack/env";

/** 試験ごとに、DB と Redis を空にしてから始める。 */
export const test = base.extend<{ cleanStack: undefined }>({
  cleanStack: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright の fixture は、1 つ目の引数を分割代入で書く決まり
    async ({}, use) => {
      await support("/reset");
      await use(undefined);
    },
    { auto: true },
  ],
});

export { expect };

async function support(path: string): Promise<void> {
  const response = await fetch(SUPPORT_URL + path, { method: "POST" });
  if (!response.ok) throw new Error(`e2e の片付けが失敗: ${path} → ${response.status}`);
}

/** 進行中のペアリングを、期限が切れたのと同じ状態にする。 */
export const expirePairings = () => support("/expire-pairings");

export const VIEWPORT = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 1280, height: 800 },
  phone: { width: 390, height: 844 },
} as const;

/** 試験用の IdP に居る利用者。名前は、IdP の画面に出るリンクの文字。 */
const USERS = { admin: "管理者（試験用）", member: "家族（試験用）" } as const;

/** 新しいブラウザ（別の人・別の端末）で、ページを開く。 */
export async function openPage(
  browser: Browser,
  size: keyof typeof VIEWPORT,
  colorScheme: "light" | "dark" = "light",
): Promise<Page> {
  const context = await browser.newContext({
    viewport: VIEWPORT[size],
    colorScheme,
    hasTouch: size !== "desktop",
    isMobile: size === "phone",
    deviceScaleFactor: size === "phone" ? 2 : 1,
  });
  return context.newPage();
}

/** 入口の画面から、試験用の IdP の利用者を選んでログインする。 */
export async function login(page: Page, who: keyof typeof USERS): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: /^ログイン/ }).click();
  await page.getByRole("link", { name: USERS[who] }).click();
  await expect(page.getByRole("heading", { name: "部屋と端末" })).toBeVisible();
}

/** 部屋の面（名札の付いた 1 枚）。 */
export function roomPanel(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

/** 管理者の画面で、部屋を追加する。 */
export async function addRoom(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: "部屋を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋を追加" });
  await dialog.getByLabel("部屋の名前").fill(name);
  await dialog.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByText(`部屋「${name}」を追加しました`)).toBeVisible();
  await expect(roomPanel(page, name)).toBeVisible();
}

/** 管理者の画面で「端末を追加」を開き、番号・名前・部屋を入れて「登録する」を押す。 */
export async function submitAddDevice(
  page: Page,
  device: { code: string; name: string; room: string },
): Promise<void> {
  if (!(await page.getByRole("dialog", { name: "端末を追加" }).isVisible())) {
    await page.getByRole("button", { name: "端末を追加" }).click();
  }
  const dialog = page.getByRole("dialog", { name: "端末を追加" });
  await dialog.getByLabel("タブレットに出ている番号").fill(device.code);
  await dialog.getByLabel("端末の名前").fill(device.name);
  await dialog.getByLabel("置く部屋").selectOption({ label: device.room });
  await dialog.getByRole("button", { name: "登録する" }).click();
}

/** タブレットで登録を始め、画面に出た 6 桁の番号を読む。 */
export async function startRegistration(tablet: Page): Promise<string> {
  await tablet.goto("/");
  await tablet.getByRole("link", { name: /この端末をタブレットとして登録する/ }).click();
  return readCode(tablet);
}

/** タブレットの登録の画面に出ている番号を読む。 */
export async function readCode(tablet: Page): Promise<string> {
  await expect(tablet.getByRole("heading", { name: /この番号を入れてください/ })).toBeVisible();
  const shown = await tablet.getByRole("img", { name: /^番号/ }).textContent();
  const code = (shown ?? "").replace(/\D/g, "");
  expect(code).toMatch(/^\d{6}$/);
  return code;
}

// --- 下ごしらえ（確かめたい操作の前に要るものを、api で直接作る） ---

type Room = { id: string; name: string };

const json = { Origin: ORIGIN };

/** 管理者としてログイン済みのページから、部屋を作る。 */
export async function seedRoom(admin: Page, name: string): Promise<Room> {
  const response = await admin.request.post("/api/rooms", { headers: json, data: { name } });
  expect(response.status()).toBe(201);
  return (await response.json()).room;
}

/** 管理者としてログイン済みのページから、端末を登録する（タブレットの側の手順も api で済ませる）。 */
export async function seedDevice(admin: Page, device: { name: string; room: Room }): Promise<void> {
  const started = await admin.request.post("/api/pairing", { headers: json });
  expect(started.status()).toBe(201);
  const { code, pairingSecret } = await started.json();
  const approved = await admin.request.post("/api/pairing/approve", {
    headers: json,
    data: { code, name: device.name, roomId: device.room.id },
  });
  expect(approved.status()).toBe(201);
  const claimed = await admin.request.post("/api/pairing/claim", {
    headers: json,
    data: { pairingSecret },
  });
  expect(claimed.status()).toBe(200);
}
