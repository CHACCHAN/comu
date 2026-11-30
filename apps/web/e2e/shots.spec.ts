// 本物の api を相手にした画面の写真を、e2e/real-shots/ に残す（git には入れない）。
// 見た目を人が確かめるためのもの。作りものの返事で撮る design-preview とは別。
import { join } from "node:path";
import type { Page } from "@playwright/test";
import {
  eew,
  eewScreen,
  expectQuakeFeedOpen,
  mockOutside,
  quakeInfo,
  seedHomeSettings,
  sendQuake,
} from "./home-support";
import { FAKE_HOME_ASSISTANT, ORIGIN } from "./stack/env";
import {
  addRoom,
  callButton,
  callTablet,
  cameraTile,
  closeDialog,
  drawPng,
  expect,
  expectPlaying,
  expectTablet,
  login,
  openAddDevice,
  openCameraPeer,
  openCameraTile,
  openHome,
  openManage,
  openPage,
  openPeople,
  openRooms,
  openTablet,
  openTabletTile,
  roomPanel,
  seedRoom,
  setHomeAssistantCameraState,
  soundButton,
  startRegistration,
  submitAddDevice,
  tabletTile,
  test,
  videoOf,
} from "./support";

const LIVING_TABLET = "リビングのタブレット";
const LIVING_CAMERA = FAKE_HOME_ASSISTANT.cameras.living.name;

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
  await shoot(admin, "add-device-choose.tablet.light");
  const dialog = await openAddDevice(admin, "タブレット");
  await dialog.getByLabel("タブレットに出ている番号").fill(code);
  await dialog.getByLabel("端末の名前").fill("リビングのタブレット");
  await dialog.getByLabel("置く部屋").selectOption({ label: "リビング" });
  await shoot(admin, "add-device-dialog.tablet.light");

  await submitAddDevice(admin, { code, name: "リビングのタブレット", room: "リビング" });
  await expectTablet(tablet, "リビングのタブレット");
  await expect(tablet.getByRole("region", { name: "時計" })).toBeVisible();
  await shoot(tablet, "tablet-home.tablet.light");
  await openRooms(tablet);
  await expect(tabletTile(tablet, "リビング", LIVING_TABLET)).toHaveAccessibleDescription(
    "つながっています",
  );
  await shoot(tablet, "tablet-rooms.tablet.light");
  await expect(
    (await openTabletTile(tablet, "リビング", LIVING_TABLET)).getByText("この端末", {
      exact: true,
    }),
  ).toBeVisible();
  await shoot(tablet, "tablet-dialog-self.tablet.light");
  await closeDialog(tablet);

  await addRoom(admin, "書斎");
  await expect(roomPanel(admin, "リビング")).toContainText("つながっています");
  await expect(admin.getByRole("status")).toHaveCount(0);
  await shoot(admin, "admin-manage.tablet.light");
  await openRooms(admin);
  await expect(tabletTile(admin, "リビング", LIVING_TABLET)).toHaveAccessibleDescription(
    "つながっています",
  );
  await shoot(admin, "admin-rooms.tablet.light");
  await openPeople(admin);
  await shoot(admin, "admin-people.tablet.light");
  await openHome(admin);
  await shoot(admin, "admin-home.tablet.light");

  // 文字サイズ「大」
  await tablet.getByRole("radio", { name: "大" }).check();
  await shoot(tablet, "tablet-rooms-large.tablet.light");
  await openHome(tablet);
  await shoot(tablet, "tablet-home-large.tablet.light");
  await tablet.getByRole("radio", { name: "標準" }).check();
  await openRooms(tablet);

  const phone = await openPage(browser, "phone", "dark");
  await login(phone, "admin", "home");
  await expect(phone.getByRole("region", { name: "時計" })).toBeVisible();
  await shoot(phone, "admin-home.phone.dark");
  await openRooms(phone);
  await expect(tabletTile(phone, "リビング", LIVING_TABLET)).toHaveAccessibleDescription(
    "つながっています",
  );
  await shoot(phone, "admin-rooms.phone.dark");

  // タブレットを閉じたあと（灯りが消える）
  await tablet.close();
  await expect(tabletTile(phone, "リビング", LIVING_TABLET)).toHaveAccessibleDescription(
    /つながっていません$/,
  );
  await shoot(phone, "admin-rooms-tablet-gone.phone.dark");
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
  await expect(tabletTile(phone, "リビング", LIVING_TABLET)).toHaveAccessibleDescription(
    "つながっています",
  );
  await shoot(phone, "home-call.phone.dark");
  await shoot(living, "tablet-home-call.tablet.light");

  // タブレットを開く・サウンドパネル
  const opened = await openTabletTile(phone, "リビング", LIVING_TABLET);
  await shoot(phone, "tablet-dialog.phone.dark");
  await soundButton(opened, LIVING_TABLET).click();
  await expect(opened.getByRole("list", { name: "効果音" }).getByRole("button")).toHaveCount(4);
  await shoot(phone, "sound-panel.phone.dark");
  await opened.getByRole("button", { name: "もどる" }).click();

  // スマホからリビングのタブレットを呼び出す
  await callButton(opened, LIVING_TABLET).click();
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

  // キッチンのタブレットから、リビングのタブレットを呼び出す（部屋から部屋へ）
  await callTablet(kitchen, "リビング", LIVING_TABLET);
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
  await expect(tabletTile(admin, "リビング", LIVING_TABLET)).toHaveAccessibleDescription(
    "つながっています",
  );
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

test("カメラの画面の写真を撮る", async ({ browser }) => {
  await openCameraPeer(browser);
  const admin = await openPage(browser, "tablet");
  await login(admin, "admin");
  const livingRoom = await seedRoom(admin, "リビング");

  const dialog = await openAddDevice(admin, "Home Assistant の機器");
  const devices = dialog.getByRole("group", { name: "Home Assistant の機器" });
  await expect(devices.getByRole("radio").first()).toBeVisible();
  await shoot(admin, "add-camera-empty.tablet.light");
  await devices
    .getByRole("radio", { name: FAKE_HOME_ASSISTANT.cameras.living.name, exact: true })
    .check();
  await dialog.getByRole("button", { name: "「リビングのカメラ」にする" }).click();
  await shoot(admin, "add-camera-filled.tablet.light");
  await dialog.getByRole("button", { name: "登録する" }).click();
  await expect(dialog).toBeHidden();
  await expect(admin.getByRole("status")).toHaveCount(0);
  await shoot(admin, "manage-camera.tablet.light");

  const living = await openTablet(browser, admin, {
    name: "リビングのタブレット",
    room: livingRoom,
  });
  await openRooms(living);
  await expect(cameraTile(living, "リビング", LIVING_CAMERA)).toHaveAccessibleDescription(
    /^映せます/,
  );
  await shoot(living, "camera-rooms.tablet.light");
  const opened = await openCameraTile(living, "リビング", LIVING_CAMERA);
  await expect(opened.getByText("いま", { exact: true })).toBeVisible({ timeout: 15_000 });
  await shoot(living, "camera-dialog.tablet.light");

  const phone = await openPage(browser, "phone", "dark");
  await login(phone, "member");
  const onPhone = await openCameraTile(phone, "リビング", LIVING_CAMERA);
  await expect(onPhone.getByText("いま", { exact: true })).toBeVisible({ timeout: 15_000 });
  await shoot(phone, "camera-dialog.phone.dark");
  await setHomeAssistantCameraState(FAKE_HOME_ASSISTANT.cameras.living.entityId, "unavailable");
  await expect(onPhone.getByRole("status")).toContainText("いまは映せません");
  await shoot(phone, "camera-unavailable.phone.dark");
});

test("ホームの画面の写真を撮る", async ({ browser }) => {
  test.setTimeout(120_000);
  const admin = await openPage(browser, "desktop");
  await mockOutside(admin);
  await login(admin, "admin", "home");
  const room = await seedRoom(admin, "リビング");
  await seedRoom(admin, "キッチン");
  await seedHomeSettings(admin, {
    weatherPlace: "chiba",
    newsTopics: ["google-top", "google-sports"],
    quakeScope: "area",
    quakeInfoMinScale: 30,
  });
  for (const [width, height] of [
    [1280, 800],
    [900, 1200],
  ] as const) {
    const posted = await admin.request.post("/api/home/photos", {
      headers: { Origin: ORIGIN, "content-type": "image/png" },
      data: await drawPng(admin, width, height),
    });
    expect(posted.status()).toBe(201);
  }
  const tablet = await openTablet(
    browser,
    admin,
    { name: "リビングのタブレット", room },
    { tab: "home", prepare: mockOutside },
  );
  const phone = await openPage(browser, "phone", "dark");
  await mockOutside(phone);
  await login(phone, "member", "home");

  const photo = (page: Page) =>
    page.getByRole("region", { name: "写真" }).getByRole("img", { name: /^写真（/ });
  for (const page of [tablet, admin, phone]) {
    await expect(page.getByRole("region", { name: "天気予報" })).toContainText("千葉の天気");
    await expect(photo(page)).toBeVisible();
    // 写真が、ゆっくり現れ終わるまで
    await page.waitForTimeout(1_500);
  }
  await shoot(tablet, "home.tablet.light");
  await shoot(admin, "home.desktop.light");
  await shoot(phone, "home.phone.dark");
  await phone.screenshot({ path: join(SHOTS, "home-full.phone.dark.png"), fullPage: true });

  // 面を押して、広げた所
  for (const [name, file] of [
    ["天気予報", "weather"],
    ["ニュース", "news"],
    ["写真", "photos"],
    ["時計", "clock"],
  ] as const) {
    await tablet.getByRole("region", { name, exact: true }).click();
    await expect(tablet.getByRole("region", { name: `${name}（広げています）` })).toBeVisible();
    if (file === "weather") await tablet.getByRole("button", { name: /^あす/ }).click();
    if (file === "news") await tablet.getByRole("button", { name: /駅前の図書館/ }).click();
    await tablet.waitForTimeout(1_200);
    await shoot(tablet, `home-open-${file}.tablet.light`);
    await tablet.getByRole("button", { name: "ホームに戻る" }).click();
  }
  await tablet.getByRole("heading", { name: "いまの様子" }).click();
  await expect(tablet.getByRole("button", { name: "ホームに戻る" })).toBeVisible();
  await tablet.waitForTimeout(600);
  await shoot(tablet, "home-open-now.tablet.light");
  await tablet.getByRole("button", { name: "ホームに戻る" }).click();
  for (const [name, file] of [
    ["天気予報", "weather"],
    ["ニュース", "news"],
    ["写真", "photos"],
  ] as const) {
    await phone.getByRole("region", { name, exact: true }).click();
    await expect(phone.getByRole("button", { name: "ホームに戻る" })).toBeVisible();
    if (file === "news") await phone.getByRole("button", { name: /駅前の図書館/ }).click();
    await phone.waitForTimeout(1_200);
    await shoot(phone, `home-open-${file}.phone.dark`);
    await phone.getByRole("button", { name: "ホームに戻る" }).click();
  }
  await admin.getByRole("region", { name: "天気予報", exact: true }).click();
  await admin.waitForTimeout(800);
  await shoot(admin, "home-open-weather.desktop.light");
  await admin.getByRole("button", { name: "ホームに戻る" }).click();

  // 管理の「ホームの画面」
  await openManage(admin);
  await admin.getByRole("heading", { name: "ホームの画面" }).scrollIntoViewIfNeeded();
  await shoot(admin, "manage-home.desktop.light");
  for (const [name, file] of [
    ["ホームの配置を変える", "home-layout-dialog"],
    ["天気・ニュース", "home-settings-dialog"],
    ["地震の知らせを決める", "quake-settings-dialog"],
    ["写真を入れる", "home-photos-dialog"],
  ] as const) {
    await admin.getByRole("button", { name }).click();
    const dialog = admin.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    if (file === "home-photos-dialog") await expect(dialog.getByRole("img")).toHaveCount(2);
    await shoot(admin, `${file}.desktop.light`);
    if (file === "quake-settings-dialog") {
      await dialog.getByRole("radio", { name: "自分で入れた音" }).scrollIntoViewIfNeeded();
      await shoot(admin, "quake-sounds-dialog.desktop.light");
      const trial = dialog.getByRole("button", { name: "緊急地震速報を試す" });
      await trial.scrollIntoViewIfNeeded();
      await shoot(admin, "quake-trial-dialog.desktop.light");
      await trial.click();
      await expect(eewScreen(admin)).toBeVisible();
      await shoot(admin, "eew-trial.desktop.light");
      await eewScreen(admin).getByRole("button", { name: "閉じる" }).click();
      await dialog.getByRole("button", { name: "地震情報を試す" }).click();
      await expect(admin.getByRole("button", { name: "地震情報を閉じる" })).toBeVisible();
      await shoot(admin, "quake-trial-banner.desktop.light");
      await admin.getByRole("button", { name: "地震情報を閉じる" }).click();
      await expect(dialog).toBeVisible();
    }
    await dialog.getByRole("button", { name: "閉じる" }).first().click();
    await expect(dialog).toHaveCount(0);
  }

  // 地震の知らせ
  await expectQuakeFeedOpen();
  await sendQuake(
    quakeInfo({
      hypocenter: "千葉県東方沖",
      magnitude: 5.2,
      maxScale: 40,
      points: [{ pref: "千葉県", scale: 40 }],
    }),
  );
  await expect(tablet.getByRole("status").filter({ hasText: "地震情報" })).toBeVisible();
  await shoot(tablet, "quake-info.tablet.light");
  // 地震の知らせは、タブレットだけ（スマホには、出ない）
  await expect(phone.getByRole("button", { name: "地震情報を閉じる" })).toHaveCount(0);
  await sendQuake(
    eew({
      eventId: `shots-${Date.now()}`,
      areas: [
        { pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 99 },
        { pref: "千葉", name: "千葉県北西部", scaleFrom: 40, scaleTo: 45 },
        { pref: "茨城", name: "茨城県南部", scaleFrom: 40, scaleTo: 45 },
        { pref: "東京", name: "東京都２３区", scaleFrom: 40, scaleTo: 40 },
      ],
    }),
  );
  await expect(eewScreen(tablet)).toBeVisible();
  await shoot(tablet, "eew.tablet.light");
  await expect(eewScreen(phone)).toHaveCount(0);
});
