// 本物の api を相手にした画面の写真を、e2e/real-shots/ に残す（git には入れない）。
// 見た目を人が確かめるためのもの。作りものの返事で撮る design-preview とは別。
import { join } from "node:path";
import type { Page } from "@playwright/test";
import {
  addRoom,
  expect,
  login,
  openPage,
  roomPanel,
  startRegistration,
  submitAddDevice,
  test,
} from "./support";

const SHOTS = join(import.meta.dirname, "real-shots");

async function shoot(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  // 出てくる時の動き（ダイアログ・知らせ）が終わってから撮る
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

test("各画面の写真を撮る", async ({ browser }) => {
  const admin = await openPage(browser, "tablet");
  const tablet = await openPage(browser, "tablet");

  await tablet.goto("/");
  await expect(tablet.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await shoot(tablet, "entry.tablet.light");

  await login(admin, "admin");
  await addRoom(admin, "リビング");
  // 「追加しました」の知らせが消えてから、次の写真を撮る
  await expect(admin.getByRole("status")).toHaveCount(0);

  const code = await startRegistration(tablet);
  await shoot(tablet, "pair.tablet.light");

  await admin.getByRole("button", { name: "端末を追加" }).click();
  const dialog = admin.getByRole("dialog", { name: "端末を追加" });
  await dialog.getByLabel("タブレットに出ている番号").fill(code);
  await dialog.getByLabel("端末の名前").fill("リビングのタブレット");
  await dialog.getByLabel("置く部屋").selectOption({ label: "リビング" });
  await shoot(admin, "add-device-dialog.tablet.light");

  await submitAddDevice(admin, { code, name: "リビングのタブレット", room: "リビング" });
  await expect(tablet.getByRole("heading", { level: 1 })).toContainText("リビングのタブレット");
  await expect(roomPanel(tablet, "リビング").getByText("この端末")).toBeVisible();
  await expect(tablet.getByRole("status")).toHaveCount(0);
  await shoot(tablet, "tablet-home.tablet.light");

  await admin.reload();
  await expect(roomPanel(admin, "リビング")).toContainText("さっきつながりました");
  await shoot(admin, "admin-home.tablet.light");

  const phone = await openPage(browser, "phone", "dark");
  await login(phone, "admin");
  await expect(roomPanel(phone, "リビング")).toContainText("リビングのタブレット");
  await shoot(phone, "admin-home.phone.dark");
});
