// フェーズ 4: タブレットのアプリ（APK）の中の画面。実機の WebView の代わりに、同じ条件を Chromium に作って確かめる
// （e2e/tablet-app.ts）: サーバーの画面・本物の Capacitor の橋・アプリの名乗り。
// 実機でしか確かめられないこと（カメラとマイクの許可・全画面・証明書）は、ここでは見ない。
import type { Browser, Page } from "@playwright/test";
import { eew, eewScreen, expectQuakeFeedOpen, seedHomeSettings, sendQuake } from "./home-support";
import { MEDIA_BROWSER_ARGS, ORIGIN } from "./stack/env";
import {
  addRoom,
  callTablet,
  closeDialog,
  deviceCard,
  deviceRow,
  drawPng,
  expect,
  expectPhotoShown,
  expectPlaying,
  expectTablet,
  login,
  openManage,
  openMore,
  openPage,
  openRoom,
  openStartCall,
  places,
  readCode,
  roomPhoto,
  seedDevice,
  seedRoom,
  seedRoomImage,
  submitAddDevice,
  test,
  videoOf,
} from "./support";
import { APP_BUILD, newTablet, openTabletApp, SHELL_URL } from "./tablet-app";

// 実機の WebView と、試験の Chromium の違いを埋める引数（APK の中の 1 枚のページの試験のため）。
//   Chromium は、外のページから手元（localhost）のサーバーを呼ぶのを、許可を聞いて止める（Local Network Access）。
//   試験のブラウザには許可を出す人がいないので、切る。`--disable-features` は最後の 1 つだけが効くので、まとめて書く
const disabled = MEDIA_BROWSER_ARGS.filter((arg) => arg.startsWith("--disable-features="))
  .map((arg) => arg.slice("--disable-features=".length))
  .concat("LocalNetworkAccessChecks");
test.use({
  launchOptions: {
    args: [
      ...MEDIA_BROWSER_ARGS.filter((arg) => !arg.startsWith("--disable-features=")),
      `--disable-features=${disabled.join(",")}`,
    ],
  },
});

const TABLET = { name: "リビングのタブレット", room: "リビング" };
const MEMBER = "家族（試験用）";
/** アプリの保存先での、端末トークンの名前。つなぐ先ごとに分かれる。 */
const TOKEN_KEY = `comu.deviceToken@${ORIGIN}`;
/** つなぐ先ごとに分ける前の APK が使っていた名前。 */
const OLD_TOKEN_KEY = "comu.deviceToken";
/** もう 1 つのサーバー（作り物。入口と、動いているかの返事だけがある）。 */
const OTHER_SERVER = "https://comu-other.test";
/** 登録したばかりの端末の設定: 誰も触らないまま 3 分で、いちばん暗く（1%）する。 */
const DIM_AFTER_MS = 3 * 60_000;
const DIMMEST = 0.01;
/** 暗くしている間の、真っ黒な画面。 */
const darkScreen = (page: Page) => page.getByRole("dialog", { name: /^暗くしています/ });
/** 端末の設定の明るさのまま、の印（src/kiosk/screen-brightness.ts と同じ）。 */
const SYSTEM_BRIGHTNESS = -1;

/** 管理者の画面で部屋を作り、アプリを初めて起動して、登録を済ませる。 */
async function installAndRegister(
  browser: Browser,
  prepare?: (app: Page) => Promise<unknown>,
  tablet: Parameters<typeof newTablet>[0] = {},
) {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  await addRoom(admin, TABLET.room);

  const device = newTablet(tablet);
  const app = await openTabletApp(browser, device);
  await prepare?.(app);
  await app.goto("/");
  const code = await readCode(app);
  await submitAddDevice(admin, { code, ...TABLET });
  await expect(admin.getByText(`端末「${TABLET.name}」を登録しました`)).toBeVisible();
  await expectTabletHome(app);
  return { admin, app, device };
}

/** アプリに、この端末の画面が出ている（「その他」に、この端末の名前）。 */
async function expectTabletHome(app: Page): Promise<void> {
  await expectTablet(app, TABLET.name);
}

/** どの APK が入っているかが、画面（「その他」）で分かる（アプリが、名乗りに入れている版）。 */
async function expectAppBuild(app: Page): Promise<void> {
  const more = await openMore(app);
  await expect(more).toContainText(`アプリ ${APP_BUILD}`);
  // 画面が要る版のアプリなので、古いとは言わない
  await expect(more.getByText("アプリが古くなっています")).toHaveCount(0);
  await closeDialog(app);
}

/** 家族として、スマホでログインし、アプリの部屋を開いて、呼べると出るまで待つ。 */
async function openMember(browser: Browser): Promise<Page> {
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await openRoom(phone, TABLET.room);
  await expect(deviceCard(phone, TABLET.name)).toHaveAccessibleDescription("呼べる");
  return phone;
}

test("アプリを初めて開くと、登録の番号から始まる。人のログインや、やめる先は出ない", async ({
  browser,
}) => {
  const app = await openTabletApp(browser, newTablet());
  await app.goto("/");

  await readCode(app);
  // アプリは、サーバーの画面を開いている（origin は、サーバーと同じ）
  expect(new URL(app.url()).origin).toBe(ORIGIN);
  expect(new URL(app.url()).pathname).toBe("/kiosk");
  await expect(app.getByRole("link", { name: /^ログイン/ })).toHaveCount(0);
  await expect(app.getByRole("link", { name: "やめる" })).toHaveCount(0);
  // つなぐ先を間違えていても、ここから直せる
  await expect(app.getByRole("button", { name: "つなぐ先を変える" })).toBeVisible();
});

test("アプリで登録すると、ホームになり、つながっていると出る。端末トークンは、アプリの保存先に入る", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser);

  // 合図（WebSocket）がつながり、在席が付く
  await expect(deviceRow(admin, TABLET.room, TABLET.name)).toContainText("つながっています");
  await openRoom(admin, TABLET.room);
  await expect(deviceCard(admin, TABLET.name)).toHaveAccessibleDescription("呼べる");

  expect(device.storage.get(TOKEN_KEY)).toEqual(expect.any(String));
  // WebView のデータ（消されることがある）には置かない
  expect(await app.evaluate((key) => localStorage.getItem(key), TOKEN_KEY)).toBeNull();
  // スクロールの棒は出さない（ページそのものも、中で送る所も）
  const scrollbars = await app.evaluate(() => [
    getComputedStyle(document.documentElement).scrollbarWidth,
    getComputedStyle(document.querySelector("main") as Element).scrollbarWidth,
  ]);
  expect(scrollbars).toEqual(["none", "none"]);
  // どの APK が入っているかが、画面（「その他」）で分かる（アプリが、名乗りに入れている版）
  await expectAppBuild(app);
});

test("アプリを起動し直しても、登録は残る。管理者が端末を削除すると、登録の番号に戻る", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser);

  await app.context().close();
  // 前の APK（端末トークンを、つなぐ先ごとに分けていなかった）で登録したタブレットも、登録が残る
  device.storage.set(OLD_TOKEN_KEY, device.storage.get(TOKEN_KEY) as string);
  device.storage.delete(TOKEN_KEY);
  const again = await openTabletApp(browser, device);
  await again.goto("/");
  await expectTabletHome(again);
  expect(device.storage.get(TOKEN_KEY)).toEqual(expect.any(String));
  expect(device.storage.has(OLD_TOKEN_KEY)).toBe(false);

  await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
  await admin.getByRole("button", { name: "この端末を削除する" }).click();
  await admin
    .getByRole("dialog", { name: `端末「${TABLET.name}」を削除しますか？` })
    .getByRole("button", { name: "削除する" })
    .click();

  await readCode(again);
  expect(device.storage.has(TOKEN_KEY)).toBe(false);
});

test("古いアプリ（APK）では、「その他」に、新しいアプリを入れてと出る。管理者の端末の行と「端末の変更」にも出る", async ({
  browser,
}) => {
  const { admin, app } = await installAndRegister(browser, undefined, { version: "0.0.1" });

  const more = await openMore(app);
  await expect(more).toContainText("アプリ 0.0.1・e2e");
  await expect(more.getByRole("status")).toHaveText(
    "アプリが古くなっています。新しいアプリを入れてください",
  );
  await closeDialog(app);

  const row = admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` });
  await expect(row).toContainText("アプリが古い");
  await row.click();
  await expect(admin.getByRole("dialog", { name: "端末の変更" }).getByRole("status")).toContainText(
    "この端末のアプリ（版 0.0.1）は古くなっています",
  );
});

test("管理者が部屋に画像を入れると、アプリの、部屋を選ぶ所（放送・まとめて呼ぶ）にも出る。起動し直しても出る", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser);
  // タブレットの「放送・まとめて呼ぶ」は、ほかにも端末がある時だけ出る
  const kitchen = await seedRoom(admin, "キッチン");
  await seedDevice(admin, { name: "キッチンのタブレット", room: kitchen });
  await openStartCall(app);
  await expect(roomPhoto(app, TABLET.room)).toHaveCount(0);

  const { rooms } = await (await admin.request.get("/api/rooms")).json();
  const living = rooms.find((room: { name: string }) => room.name === TABLET.room);
  await seedRoomImage(admin, living.id, await drawPng(admin, 320, 240));

  // アプリは、端末トークンのヘッダを付けて画像を取る（Cookie が無いので、`<img>` に api の URL を書くだけでは取れない）
  expect(await expectPhotoShown(roomPhoto(app, TABLET.room))).toEqual({ width: 320, height: 240 });

  const again = await openTabletApp(browser, device);
  await again.goto("/");
  await expectTabletHome(again);
  await openStartCall(again);
  await expectPhotoShown(roomPhoto(again, TABLET.room));
});

test("スマホからの呼び出しに、アプリで出ると、おたがいの映像が届く。通話の音量は、端末の設定（初めは 80%）になる", async ({
  browser,
}) => {
  const { app, device } = await installAndRegister(browser);
  const phone = await openMember(browser);

  await callTablet(phone, TABLET.room, TABLET.name);
  const incoming = app.getByRole("dialog", { name: /から、呼び出しです/ });
  await expect(incoming).toContainText(`${MEMBER} さん`);
  // 鳴っている間は、まだ通話の音量に触らない（マイクを開いてから、端末が「通話」の状態になる）
  expect(device.callVolumes).toEqual([]);
  await incoming.getByRole("button", { name: "出る" }).click();

  await expect(app.getByRole("dialog", { name: /通話中/ })).toContainText(`${MEMBER}と通話中`);
  await expectPlaying(videoOf(phone, TABLET.room));
  await expectPlaying(videoOf(app, MEMBER));
  await expectPlaying(videoOf(app, "こちら"));
  // つながったら、通話の音量を、端末の設定にそろえる
  await expect.poll(() => device.callVolumes).toEqual([80]);

  await phone.getByRole("button", { name: "切る", exact: true }).click();
  await expect(app.getByText("通話が終わりました。")).toBeVisible();
  await expectTabletHome(app);
});

test("管理者が「通話の音量」を変えると、次の通話から、その音量になる", async ({ browser }) => {
  const { admin, app, device } = await installAndRegister(browser);

  await openManage(admin);
  await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
  const dialog = admin.getByRole("dialog", { name: "端末の変更" });
  const volume = dialog.getByLabel("通話の音量");
  await expect(volume).toHaveValue("80");
  await expect(dialog).toContainText("声はスピーカーから出ます");
  await volume.selectOption({ label: "100%（いちばん大きく）" });
  await dialog.getByRole("button", { name: "保存する" }).click();
  await expect(admin.getByText("端末の変更を保存しました")).toBeVisible();

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await callTablet(phone, TABLET.room, TABLET.name);
  await app
    .getByRole("dialog", { name: /から、呼び出しです/ })
    .getByRole("button", { name: "出る" })
    .click();
  await expect(app.getByRole("dialog", { name: /通話中/ })).toBeVisible();
  await expect.poll(() => device.callVolumes).toEqual([100]);
});

test("アプリは、しばらく誰も触らないと、ディスプレイを暗くし、真っ黒な画面に時計だけを出す。触ると、元に戻る", async ({
  browser,
}) => {
  const { app, device } = await installAndRegister(browser, (page) => page.clock.install());
  // 部屋の面を開いておく（暗くなると、ホームに戻る）
  await openRoom(app, TABLET.room);
  // 暗い画面を触る所: 下にあるのは、レールの「人」
  const people = places(app).getByRole("button", { name: /^人/ });
  const home = places(app).getByRole("button", { name: "ホーム", exact: true });
  const box = await people.boundingBox();
  if (!box) throw new Error("「人」の場所が分からない");

  await test.step("時間が来るまでは、端末の設定の明るさのまま", async () => {
    await app.clock.fastForward(DIM_AFTER_MS - 5_000);
    await app.waitForTimeout(300);
    expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await expect(darkScreen(app)).toHaveCount(0);
  });

  await test.step("時間が来ると、明るさが下がり、真っ黒な画面の右上に、時計だけが出る", async () => {
    await app.clock.fastForward(5_000);
    await expect.poll(() => device.brightness).toBe(DIMMEST);
    await expect(darkScreen(app)).toBeVisible();
    await expect(darkScreen(app)).toHaveCSS("background-color", "rgb(0, 0, 0)");
    const clock = darkScreen(app).getByRole("time");
    await expect(clock).toHaveText(/^\d+ 時 \d+ 分\d\d:\d\d$/);
    // 時計のほかには、何も出さない
    expect(await darkScreen(app).evaluate((dialog) => dialog.children.length)).toBe(1);
    const at = await clock.boundingBox();
    const screen = app.viewportSize();
    if (!at || !screen) throw new Error("時計の場所が分からない");
    expect(at.x).toBeGreaterThan(screen.width / 2);
    expect(at.y + at.height).toBeLessThan(screen.height / 4);
  });

  await test.step("触ると、すぐに戻る。その 1 回では、下にあるボタン（レールの「人」）は押されない", async () => {
    await app.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(darkScreen(app)).toHaveCount(0);
    await expect.poll(() => device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await app.waitForTimeout(400);
    await expect(people).not.toHaveAttribute("aria-current", "page");
    // 暗くなった時に、「ホーム」へ戻してある（次に来た人が、家の入口の画面から始められる）
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(app.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
    await expectTabletHome(app);
  });

  await test.step("触ってから、また同じ長さだけ待つと、暗くなる", async () => {
    // ホームの面を広げたままにしておく
    await app.getByRole("region", { name: "時計", exact: true }).click();
    await expect(app.getByRole("button", { name: "ホームに戻る" })).toBeVisible();
    await app.clock.fastForward(DIM_AFTER_MS - 5_000);
    await app.waitForTimeout(300);
    expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await app.clock.fastForward(5_000);
    await expect.poll(() => device.brightness).toBe(DIMMEST);
    await expect(darkScreen(app)).toBeVisible();
  });

  await test.step("暗くなると、広げていた面は、元の配置に戻る", async () => {
    await app.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(darkScreen(app)).toHaveCount(0);
    await expect(app.getByRole("button", { name: "ホームに戻る" })).toHaveCount(0);
    await expect(app.getByRole("region", { name: "天気予報", exact: true })).toBeVisible();
  });
});

test("暗い間に呼び出されると、ひとりでに明るくなる。通話の画面が出ている間は、暗くならない", async ({
  browser,
}) => {
  const { app, device } = await installAndRegister(browser, (page) => page.clock.install());
  const phone = await openMember(browser);

  await app.clock.fastForward(DIM_AFTER_MS);
  await expect.poll(() => device.brightness).toBe(DIMMEST);

  await callTablet(phone, TABLET.room, TABLET.name);
  const incoming = app.getByRole("dialog", { name: /から、呼び出しです/ });
  await expect(incoming).toContainText(`${MEMBER} さん`);
  await expect.poll(() => device.brightness).toBe(SYSTEM_BRIGHTNESS);
  await expect(darkScreen(app)).toHaveCount(0);

  await incoming.getByRole("button", { name: "出る" }).click();
  await expect(app.getByRole("dialog", { name: /通話中/ })).toBeVisible();
  await app.clock.fastForward(DIM_AFTER_MS);
  await app.waitForTimeout(300);
  expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
});

test("暗い間に緊急地震速報が届くと、ひとりでに明るくなって、画面に出る。出ている間は、暗くならない", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser, (page) => page.clock.install());
  await seedHomeSettings(admin, { quakeScope: "all" });
  await expectQuakeFeedOpen();

  await app.clock.fastForward(DIM_AFTER_MS);
  await expect.poll(() => device.brightness).toBe(DIMMEST);
  await expect(darkScreen(app)).toBeVisible();

  await sendQuake(
    eew({
      eventId: `e2e-app-${Date.now()}`,
      areas: [{ pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 99 }],
    }),
  );
  await expect(eewScreen(app)).toContainText("強い揺れに、警戒してください");
  await expect.poll(() => device.brightness).toBe(SYSTEM_BRIGHTNESS);
  await expect(darkScreen(app)).toHaveCount(0);

  // 出ている間は、暗くならない。閉じると、また数え始める
  await app.clock.fastForward(60_000);
  await app.waitForTimeout(300);
  expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
  await eewScreen(app).getByRole("button", { name: "閉じる" }).click();
  await expect(eewScreen(app)).toHaveCount(0);
  await app.clock.fastForward(DIM_AFTER_MS);
  await expect.poll(() => device.brightness).toBe(DIMMEST);
});

/** 管理者の画面で、端末のディスプレイの設定を変える。タブレットに新しい設定が届くまで待つ。 */
async function changeDisplay(
  admin: Page,
  app: Page,
  choice: { after: string; brightness?: string },
): Promise<void> {
  await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
  const dialog = admin.getByRole("dialog", { name: "端末の変更" });
  await dialog
    .getByLabel("使っていない時に、ディスプレイを暗くする")
    .selectOption({ label: choice.after });
  if (choice.brightness !== undefined) {
    await dialog.getByLabel("暗い時の明るさ").selectOption({ label: choice.brightness });
  }
  // 「一覧が変わった」の合図で、タブレットが端末の一覧を取り直す
  const refreshed = app.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/devices",
  );
  await dialog.getByRole("button", { name: "保存する" }).click();
  // 保存できると、窓が閉じる（知らせは、前のものが残っていることがあるので、見ない）
  await expect(dialog).toHaveCount(0);
  await refreshed;
  await app.waitForTimeout(300);
}

test("管理者が、暗くするまでの時間と明るさを変えると、タブレットはすぐに従う。「暗くしない」にすると、暗くならない", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser, (page) => page.clock.install());

  await test.step("30 秒・25% にすると、30 秒で 25% になる", async () => {
    await changeDisplay(admin, app, { after: "30 秒", brightness: "25%" });
    await app.clock.fastForward(25_000);
    await app.waitForTimeout(300);
    expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await app.clock.fastForward(5_000);
    await expect.poll(() => device.brightness).toBe(0.25);
  });

  await test.step("暗い間に「暗くしない」にすると、明るく戻り、そのあとは暗くならない", async () => {
    await expect(darkScreen(app)).toBeVisible();
    await changeDisplay(admin, app, { after: "暗くしない" });
    await expect.poll(() => device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await expect(darkScreen(app)).toHaveCount(0);
    await app.clock.fastForward(60 * 60_000);
    await app.waitForTimeout(300);
    expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
  });

  await test.step("選んだ設定は、開き直しても残っている", async () => {
    await changeDisplay(admin, app, { after: "10 分", brightness: "5%" });
    await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
    const dialog = admin.getByRole("dialog", { name: "端末の変更" });
    await expect(dialog.getByLabel("使っていない時に、ディスプレイを暗くする")).toHaveValue("600");
    await expect(dialog.getByLabel("暗い時の明るさ")).toHaveValue("5");
  });
});

// --- サーバーに届かない時（APK の中の 1 枚のページ） ---

test("サーバーに届かない間は、アプリの中の「つながりません」が出て、戻ると、ひとりでにサーバーの画面を開く", async ({
  browser,
}) => {
  const app = await openTabletApp(browser, newTablet());
  // サーバーが止まっている（入口は答えるが、中が動いていない）
  await app.route(`${ORIGIN}/api/health`, (route) =>
    route.fulfill({ status: 503, json: { status: "degraded" } }),
  );
  await app.goto(SHELL_URL);

  await expect(app.getByRole("heading", { name: "サーバーにつながりません" })).toBeVisible();
  await expect(app.getByText(`つなぐ先: ${ORIGIN}`)).toBeVisible();
  await expect(app.getByText(`アプリ ${APP_BUILD}`)).toBeVisible();

  await test.step("「やり直す」を押しても、止まっている間は、そのまま待つ", async () => {
    await app.getByRole("button", { name: "やり直す" }).click();
    await expect(app.getByRole("status")).toHaveText("まだ、つながりません。このまま待ちます。");
    expect(app.url()).toBe(SHELL_URL);
  });

  await test.step("サーバーに、まったく届かない時も、同じ", async () => {
    await app.unroute(`${ORIGIN}/api/health`);
    await app.route(`${ORIGIN}/api/health`, (route) => route.abort());
    await app.getByRole("button", { name: "やり直す" }).click();
    await expect(app.getByRole("status")).toHaveText("まだ、つながりません。このまま待ちます。");
  });

  await test.step("ここから、つなぐ先を変える画面へ行ける。「もどる」で、待つ画面に戻る", async () => {
    await app.getByRole("button", { name: "つなぐ先を変える" }).click();
    await expect(app.getByRole("heading", { name: "つなぐ先を変える" })).toBeVisible();
    await expect(app.getByLabel("サーバーの URL")).toHaveValue(ORIGIN);
    await app.getByRole("button", { name: "もどる" }).click();
    await expect(app.getByRole("heading", { name: "サーバーにつながりません" })).toBeVisible();
  });

  await test.step("サーバーが戻ると、誰も触らなくても、サーバーの画面（登録の番号）を開く", async () => {
    await app.unroute(`${ORIGIN}/api/health`);
    await readCode(app);
    expect(new URL(app.url()).origin).toBe(ORIGIN);
  });
});

// --- アプリの設定（つなぐ先） ---

/**
 * もう 1 つのサーバーを、作り物で立てる（動いているかの返事と、入口のページだけ）。
 * `up: false` は、名前はあるが、届かないサーバー。
 */
async function otherServer(app: Page, origin: string, options: { up: boolean }): Promise<void> {
  await app.context().route(`${origin}/**`, (route) => {
    if (!options.up) return route.abort();
    if (new URL(route.request().url()).pathname === "/api/health") {
      return route.fulfill({
        json: { status: "ok" },
        // 本物の api と同じに、APK の中のページにだけ読ませる
        headers: { "Access-Control-Allow-Origin": new URL(SHELL_URL).origin },
      });
    }
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: "<title>もう 1 つの comu</title>",
    });
  });
}

test("つなぐ先を決めていないアプリは、つなぐ先を決める画面から始まる。つながった先だけを覚える", async ({
  browser,
}) => {
  const device = newTablet({ server: "" });
  const app = await openTabletApp(browser, device);
  await otherServer(app, OTHER_SERVER, { up: true });
  await otherServer(app, "https://comu-down.test", { up: false });
  await app.goto(SHELL_URL);

  await expect(app.getByRole("heading", { name: "つなぐ先を決めてください" })).toBeVisible();
  await expect(app.getByText("つなぐ先: まだ決めていません")).toBeVisible();
  // 戻る先が無い
  await expect(app.getByRole("button", { name: "もどる" })).toHaveCount(0);
  const url = app.getByLabel("サーバーの URL");
  const connect = app.getByRole("button", { name: "この先につなぐ" });

  await test.step("何も入れない・https でない先は、断る", async () => {
    await connect.click();
    await expect(app.getByRole("alert")).toContainText("https:// で始まる URL を入れてください");
    await url.fill("http://comu-other.test");
    await connect.click();
    await expect(app.getByRole("alert")).toContainText("https:// で始まる URL を入れてください");
    expect(device.server).toBe("");
  });

  await test.step("つながらない先は、覚えない", async () => {
    await url.fill("https://comu-down.test");
    await connect.click();
    await expect(app.getByRole("alert")).toContainText("この先には、つながりませんでした");
    expect(device.server).toBe("");
    expect(app.url()).toBe(SHELL_URL);
  });

  await test.step("つながる先を入れると、覚えて、そのサーバーの画面を開く（https:// と、後ろの道は、無くてよい）", async () => {
    await url.fill(" comu-other.test/pair ");
    await connect.click();
    await expect(app).toHaveTitle("もう 1 つの comu");
    expect(app.url()).toBe(`${OTHER_SERVER}/`);
    expect(device.server).toBe(OTHER_SERVER);
  });
});

test("タブレットの画面の「つなぐ先を変える」から、つなぐ先を変えられる。「もどる」なら、何も変わらない", async ({
  browser,
}) => {
  const { app, device } = await installAndRegister(browser);
  await otherServer(app, OTHER_SERVER, { up: true });

  await test.step("「その他」の「つなぐ先を変える」から行ける。「もどる」で、元の画面（ホーム）に戻る", async () => {
    await (await openMore(app)).getByRole("button", { name: "つなぐ先を変える" }).click();
    await expect(app.getByRole("heading", { name: "つなぐ先を変える" })).toBeVisible();
    expect(app.url()).toBe(SHELL_URL);
    await expect(app.getByLabel("サーバーの URL")).toHaveValue(ORIGIN);
    await app.getByRole("button", { name: "もどる" }).click();
    await expectTabletHome(app);
    expect(device.server).toBe(ORIGIN);
  });

  await test.step("新しい先を入れると、そのサーバーの画面を開く。前のサーバーの登録は、消さずに取っておく", async () => {
    await (await openMore(app)).getByRole("button", { name: "つなぐ先を変える" }).click();
    await app.getByLabel("サーバーの URL").fill(OTHER_SERVER);
    await app.getByRole("button", { name: "この先につなぐ" }).click();
    await expect(app).toHaveTitle("もう 1 つの comu");
    expect(device.server).toBe(OTHER_SERVER);
    expect(device.storage.get(TOKEN_KEY)).toEqual(expect.any(String));
  });

  await test.step("前のサーバーに戻すと、登録し直さずに、ホームが出る", async () => {
    device.server = ORIGIN;
    await app.goto("/");
    await expectTabletHome(app);
  });
});

// --- サーバーに新しい画面が出た時 ---

/**
 * 本番と同じに、画面に版を持たせる（本番では、ビルドのたびに変わる版が、入口の HTML に入り、
 * サーバーが、配っている版を合図の `hello` で知らせる。e2e の画面は開発の物なので、版が無い）。
 * `served.build` を変えて `deploy()` を呼ぶと、サーバーを新しい版に入れ替えたのと同じになる（合図が 1 度切れる）。
 */
async function withBuilds(page: Page, served: { build: string }): Promise<{ deploy: () => void }> {
  await page.route(
    (url) => url.origin === ORIGIN && !/^\/(api|src|node_modules|@)/.test(url.pathname),
    async (route) => {
      if (route.request().resourceType() !== "document") return route.fallback();
      const response = await route.fetch();
      const html = (await response.text()).replace(
        "<head>",
        `<head><meta name="comu-build" content="${served.build}" />`,
      );
      await route.fulfill({ response, body: html });
    },
  );
  const sockets = new Set<{ close: (options: { code: number }) => Promise<void> }>();
  await page.routeWebSocket(/\/api\/realtime\/ws/, (inPage) => {
    const server = inPage.connectToServer();
    sockets.add(inPage);
    server.onMessage((message) => {
      const data = JSON.parse(String(message));
      inPage.send(
        JSON.stringify(data.type === "hello" ? { ...data, webBuild: served.build } : data),
      );
    });
  });
  return {
    deploy: () => {
      for (const socket of sockets) void socket.close({ code: 1012 });
      sockets.clear();
    },
  };
}

/** 画面が読み込み直されたかを、あとで見分けるための印。`seePage` で付け、読み込み直すと消える。 */
const isMarkedPage = (page: Page) =>
  page
    .evaluate(() => (window as { e2eSeen?: boolean }).e2eSeen === true)
    .catch(
      // 読み込み直している最中は、前の画面が無くなっている
      () => false,
    );
const seePage = (page: Page) =>
  page.evaluate(() => {
    (window as { e2eSeen?: boolean }).e2eSeen = true;
  });

test("サーバーに新しい画面が出ると、タブレットは、ひとりでに読み込み直す（1 度だけ）", async ({
  browser,
}) => {
  const served = { build: "build-1" };
  let stack = { deploy: () => {} };
  const { app } = await installAndRegister(browser, async (page) => {
    stack = await withBuilds(page, served);
  });
  let loads = 0;
  app.on("load", () => loads++);
  await seePage(app);

  await test.step("同じ版のままサーバーが起き直しても、読み込み直さない", async () => {
    stack.deploy();
    await app.waitForTimeout(3_000);
    expect(await isMarkedPage(app)).toBe(true);
  });

  await test.step("新しい版に入れ替わると、読み込み直して、ホームに戻る", async () => {
    served.build = "build-2";
    stack.deploy();
    await expect.poll(() => isMarkedPage(app)).toBe(false);
    await expectTabletHome(app);
    await expectAppBuild(app);
  });

  await test.step("読み込み直すのは、1 度だけ", async () => {
    await app.waitForTimeout(3_000);
    expect(loads).toBe(1);
  });
});

test("通話の間に新しい画面が出ても、通話は切らない。終わってから、読み込み直す", async ({
  browser,
}) => {
  const served = { build: "build-1" };
  let stack = { deploy: () => {} };
  const { app } = await installAndRegister(browser, async (page) => {
    stack = await withBuilds(page, served);
  });
  const phone = await openMember(browser);

  await callTablet(phone, TABLET.room, TABLET.name);
  await app
    .getByRole("dialog", { name: /から、呼び出しです/ })
    .getByRole("button", { name: "出る" })
    .click();
  await expect(app.getByRole("dialog", { name: /通話中/ })).toBeVisible();
  await expectPlaying(videoOf(app, MEMBER));
  await seePage(app);

  await test.step("通話の間は、読み込み直さない", async () => {
    served.build = "build-2";
    stack.deploy();
    await app.waitForTimeout(4_000);
    expect(await isMarkedPage(app)).toBe(true);
    await expect(app.getByRole("dialog", { name: /通話中/ })).toBeVisible();
    await expectPlaying(videoOf(app, MEMBER));
  });

  await test.step("通話が終わると、読み込み直す", async () => {
    await phone.getByRole("button", { name: "切る", exact: true }).click();
    await expect.poll(() => isMarkedPage(app), { timeout: 20_000 }).toBe(false);
    await expectTabletHome(app);
  });
});
