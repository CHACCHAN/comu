// フェーズ 4: タブレットのアプリ（APK）の中の画面。実機の WebView の代わりに、同じ条件を Chromium に作って確かめる
// （e2e/tablet-app.ts）: ビルド済みの画面・別の origin（https://localhost）・本物の Capacitor の橋。
// 実機でしか確かめられないこと（カメラとマイクの許可・全画面・証明書）は、ここでは見ない。
import { TABLET_APP_ORIGIN } from "@comu/shared";
import type { Browser, Page } from "@playwright/test";
import { MEDIA_BROWSER_ARGS } from "./stack/env";
import {
  addRoom,
  drawPng,
  expect,
  expectPhotoShown,
  expectPlaying,
  login,
  openPage,
  readCode,
  roomPanel,
  roomPhoto,
  seedRoomImage,
  submitAddDevice,
  test,
  videoOf,
} from "./support";
import { newTablet, openTabletApp } from "./tablet-app";

// 実機の WebView と、試験の Chromium の違いを埋める引数。
//   Chromium は、外のページから手元（localhost）の api を呼ぶのを、許可を聞いて止める（Local Network Access）。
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
const TOKEN_KEY = "comu.deviceToken";
/** 登録したばかりの端末の設定: 誰も触らないまま 3 分で、いちばん暗く（1%）する。 */
const DIM_AFTER_MS = 3 * 60_000;
const DIMMEST = 0.01;
/** 暗くしている間の、真っ黒な画面。 */
const darkScreen = (page: Page) => page.getByRole("dialog", { name: /^暗くしています/ });
/** 端末の設定の明るさのまま、の印（src/screen-brightness.ts と同じ）。 */
const SYSTEM_BRIGHTNESS = -1;

/** 管理者の画面で部屋を作り、アプリを初めて起動して、登録を済ませる。 */
async function installAndRegister(browser: Browser, prepare?: (app: Page) => Promise<unknown>) {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  await addRoom(admin, TABLET.room);

  const device = newTablet();
  const app = await openTabletApp(browser, device);
  await prepare?.(app);
  await app.goto("/");
  const code = await readCode(app);
  await submitAddDevice(admin, { code, ...TABLET });
  await expect(admin.getByText(`端末「${TABLET.name}」を登録しました`)).toBeVisible();
  await expectTabletHome(app);
  return { admin, app, device };
}

async function expectTabletHome(app: Page): Promise<void> {
  await expect(app.getByRole("heading", { level: 1 })).toContainText(TABLET.name);
}

test("アプリを初めて開くと、登録の番号から始まる。人のログインや、やめる先は出ない", async ({
  browser,
}) => {
  const app = await openTabletApp(browser, newTablet());
  await app.goto("/");

  await readCode(app);
  expect(new URL(app.url()).origin).toBe(TABLET_APP_ORIGIN);
  expect(new URL(app.url()).pathname).toBe("/pair");
  await expect(app.getByRole("link", { name: /^ログイン/ })).toHaveCount(0);
  await expect(app.getByRole("link", { name: "やめる" })).toHaveCount(0);
});

test("アプリで登録すると、ホームになり、つながっていると出る。端末トークンは、アプリの保存先に入る", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser);

  // 合図（WebSocket）も別の origin からつながり、在席が付く
  await admin.getByRole("tab", { name: "ホーム" }).click();
  await expect(roomPanel(admin, TABLET.room)).toContainText("いま、つながります");

  expect(device.storage.get(TOKEN_KEY)).toEqual(expect.any(String));
  // WebView のデータ（消されることがある）には置かない
  expect(await app.evaluate((key) => localStorage.getItem(key), TOKEN_KEY)).toBeNull();
  // スクロールの棒は出さない（ページそのものも、中で送る所も）
  const scrollbars = await app.evaluate(() => [
    getComputedStyle(document.documentElement).scrollbarWidth,
    getComputedStyle(document.querySelector("main") as Element).scrollbarWidth,
  ]);
  expect(scrollbars).toEqual(["none", "none"]);
  // どの APK が入っているかが、画面で分かる
  await expect(app.getByText("アプリ 0.0.0・e2e")).toBeVisible();
});

test("アプリを起動し直しても、登録は残る。管理者が端末を削除すると、登録の番号に戻る", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser);

  await app.context().close();
  const again = await openTabletApp(browser, device);
  await again.goto("/");
  await expectTabletHome(again);

  await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
  await admin.getByRole("button", { name: "この端末を削除する" }).click();
  await admin
    .getByRole("dialog", { name: `端末「${TABLET.name}」を削除しますか？` })
    .getByRole("button", { name: "削除する" })
    .click();

  await readCode(again);
  expect(device.storage.has(TOKEN_KEY)).toBe(false);
});

test("管理者が部屋に画像を入れると、アプリのカードにも出る。起動し直しても出る", async ({
  browser,
}) => {
  const { admin, app, device } = await installAndRegister(browser);
  await expect(roomPhoto(app, TABLET.room)).toHaveCount(0);

  const { rooms } = await (await admin.request.get("/api/rooms")).json();
  await seedRoomImage(admin, rooms[0].id, await drawPng(admin, 320, 240));

  // アプリは、別の origin から、端末トークンのヘッダを付けて画像を取る（`<img>` に api の URL を書くだけでは取れない）
  expect(await expectPhotoShown(roomPhoto(app, TABLET.room))).toEqual({ width: 320, height: 240 });

  const again = await openTabletApp(browser, device);
  await again.goto("/");
  await expectTabletHome(again);
  await expectPhotoShown(roomPhoto(again, TABLET.room));
});

test("スマホからの呼び出しに、アプリで出ると、おたがいの映像が届く", async ({ browser }) => {
  const { app } = await installAndRegister(browser);
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(roomPanel(phone, TABLET.room)).toContainText("いま、つながります");

  await phone.getByRole("button", { name: `「${TABLET.room}」を呼び出す` }).click();
  const incoming = app.getByRole("dialog", { name: /から、呼び出しです/ });
  await expect(incoming).toContainText(`${MEMBER} さん`);
  await incoming.getByRole("button", { name: "出る" }).click();

  await expect(app.getByRole("dialog", { name: /通話中/ })).toContainText(`${MEMBER}と通話中`);
  await expectPlaying(videoOf(phone, TABLET.room));
  await expectPlaying(videoOf(app, MEMBER));
  await expectPlaying(videoOf(app, "こちら"));

  await phone.getByRole("button", { name: "切る", exact: true }).click();
  await expect(app.getByText("通話が終わりました。")).toBeVisible();
  await expectTabletHome(app);
});

test("アプリは、しばらく誰も触らないと、ディスプレイを暗くし、真っ黒な画面に時計だけを出す。触ると、元に戻る", async ({
  browser,
}) => {
  const { app, device } = await installAndRegister(browser, (page) => page.clock.install());
  const large = app.getByRole("radio", { name: "大" });
  const box = await large.boundingBox();
  if (!box) throw new Error("「大」の場所が分からない");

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

  await test.step("触ると、すぐに戻る。その 1 回では、下にあるボタン（文字サイズの「大」）は押されない", async () => {
    await app.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(darkScreen(app)).toHaveCount(0);
    await expect.poll(() => device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await app.waitForTimeout(400);
    await expect(app.getByRole("radio", { name: "標準" })).toBeChecked();
    await expectTabletHome(app);
  });

  await test.step("触ってから、また同じ長さだけ待つと、暗くなる", async () => {
    await app.clock.fastForward(DIM_AFTER_MS - 5_000);
    await app.waitForTimeout(300);
    expect(device.brightness).toBe(SYSTEM_BRIGHTNESS);
    await app.clock.fastForward(5_000);
    await expect.poll(() => device.brightness).toBe(DIMMEST);
    await expect(darkScreen(app)).toBeVisible();
  });
});

test("暗い間に呼び出されると、ひとりでに明るくなる。通話の画面が出ている間は、暗くならない", async ({
  browser,
}) => {
  const { app, device } = await installAndRegister(browser, (page) => page.clock.install());
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(roomPanel(phone, TABLET.room)).toContainText("いま、つながります");

  await app.clock.fastForward(DIM_AFTER_MS);
  await expect.poll(() => device.brightness).toBe(DIMMEST);

  await phone.getByRole("button", { name: `「${TABLET.room}」を呼び出す` }).click();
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
