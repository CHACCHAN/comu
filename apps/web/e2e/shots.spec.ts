// 本物の api を相手にした画面の写真を、e2e/real-shots/ に残す（git には入れない）。
// 見た目を人が確かめるためのもの。作りものの返事で撮る design-preview とは別。
import { join } from "node:path";
import type { Page } from "@playwright/test";
import {
  addRoom,
  expect,
  expectPlaying,
  login,
  openPage,
  openTablet,
  roomPanel,
  seedRoom,
  startRegistration,
  submitAddDevice,
  test,
  videoOf,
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
  await expect(roomPanel(tablet, "リビング").getByText("この端末", { exact: true })).toBeVisible();
  await expect(tablet.getByRole("status")).toHaveCount(0);
  await shoot(tablet, "tablet-home.tablet.light");

  await addRoom(admin, "書斎");
  await expect(roomPanel(admin, "リビング")).toContainText("つながっています");
  await expect(admin.getByRole("status")).toHaveCount(0);
  await shoot(admin, "admin-manage.tablet.light");
  await admin.getByRole("tab", { name: "ホーム" }).click();
  await expect(roomPanel(admin, "リビング")).toContainText("つながっています");
  await shoot(admin, "admin-home.tablet.light");

  // 文字サイズ「大」
  await tablet.getByRole("radio", { name: "大" }).check();
  await shoot(tablet, "tablet-home-large.tablet.light");
  await tablet.getByRole("radio", { name: "標準" }).check();

  const phone = await openPage(browser, "phone", "dark");
  await login(phone, "admin");
  await expect(roomPanel(phone, "リビング")).toContainText("つながっています");
  await shoot(phone, "admin-home.phone.dark");

  // タブレットを閉じたあと（灯りが消える）
  await tablet.close();
  await expect(roomPanel(phone, "リビング")).toContainText("つながっていません");
  await shoot(phone, "admin-home-tablet-gone.phone.dark");
});

test("通話の画面の写真を撮る", async ({ browser }) => {
  test.setTimeout(120_000);
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const livingRoom = await seedRoom(admin, "リビング");
  const kitchenRoom = await seedRoom(admin, "キッチン");
  const living = await openTablet(browser, admin, {
    name: "リビングのタブレット",
    room: livingRoom,
  });
  const kitchen = await openTablet(
    browser,
    admin,
    { name: "キッチンのタブレット", room: kitchenRoom },
    { colorScheme: "dark" },
  );
  const phone = await openPage(browser, "phone", "dark");
  await login(phone, "member");
  await expect(roomPanel(phone, "リビング")).toContainText("いま、つながります");
  await shoot(phone, "home-call.phone.dark");
  await shoot(living, "tablet-home-call.tablet.light");

  // スマホからリビングを呼び出す
  await phone.getByRole("button", { name: "「リビング」を呼び出す" }).click();
  await expect(living.getByRole("button", { name: "出る" })).toBeVisible();
  await expectPlaying(videoOf(phone, "こちら"));
  await shoot(phone, "call-outgoing.phone.dark");
  await shoot(living, "call-incoming.tablet.light");

  await living.getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(phone, "リビング"));
  await expectPlaying(videoOf(living, "家族（試験用）"));
  await expectPlaying(videoOf(living, "こちら"));
  await shoot(phone, "call-talking.phone.dark");
  await shoot(living, "call-talking.tablet.light");

  await phone.getByRole("button", { name: "切る", exact: true }).click();
  await expect(living.getByText("通話が終わりました。")).toBeVisible();
  await shoot(living, "call-ended.tablet.light");
  await expect(living.getByRole("dialog")).toHaveCount(0);

  // キッチンのタブレットから、リビングを呼び出す（部屋から部屋へ）
  await kitchen.getByRole("button", { name: "「リビング」を呼び出す" }).click();
  await expect(living.getByRole("button", { name: "出る" })).toBeVisible();
  await shoot(kitchen, "call-outgoing.tablet.dark");
  await shoot(living, "call-incoming-from-room.tablet.light");
  await living.getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(kitchen, "リビング"));
  await expectPlaying(videoOf(living, "キッチン"));
  await shoot(kitchen, "call-talking.tablet.dark");
  await kitchen.getByRole("button", { name: "切る", exact: true }).click();
  await expect(living.getByRole("dialog")).toHaveCount(0);

  // パソコンから、家じゅうへ放送する
  await admin.reload();
  await expect(roomPanel(admin, "リビング")).toContainText("いま、つながります");
  await admin.getByRole("button", { name: "放送・まとめて呼ぶ" }).click();
  const choose = admin.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
  await choose.getByRole("checkbox", { name: /^家じゅう/ }).check();
  await shoot(admin, "start-call-dialog.desktop.light");
  await choose.getByRole("button", { name: "放送を始める" }).click();
  await expectPlaying(videoOf(living, "管理者（試験用）"));
  await expectPlaying(videoOf(kitchen, "管理者（試験用）"));
  await expect(admin.getByRole("list", { name: "相手の様子" })).toContainText(
    "キッチン聞いています",
  );
  await shoot(admin, "call-broadcasting.desktop.light");
  await shoot(living, "call-listening.tablet.light");
  await shoot(kitchen, "call-listening.tablet.dark");
});
