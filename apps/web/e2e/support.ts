// e2e の試験で使う道具。画面の操作は、人が見るもの（役割・ラベル・文字）で書く。
import {
  type Browser,
  type BrowserContext,
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import { FAKE_HOME_ASSISTANT_URL, ORIGIN, SUPPORT_URL } from "./stack/env";

/** `openPage` が開いた画面の入れ物。試験が終わるたびに閉じる。 */
const opened = new Set<BrowserContext>();

/** `openPage` を通さずに開いた画面の入れ物も、試験が終わったら閉じるようにする。 */
export function closeAfterTest(context: BrowserContext): void {
  opened.add(context);
  waitOutClosingDialogs(context);
}

/**
 * ダイアログが閉じる動きの間（0.2 秒ほど）は、次の操作を待たせる。
 * 閉じる動きの間、ダイアログの後ろを押しても、ライブラリ（UI SDK）が、その押しを捨てる（押し抜けを防ぐ、決めた動き）。
 * 閉じている板と覆いは inert で、Playwright には「下のボタンが押せる」と見えるので、待たずに押して、何も起きない。
 * 人は、そんなに速く押さないので、試験の側で、閉じ終わるのを待つ（覆いが見えている間は、Playwright が、操作の前に待つ）。
 */
function waitOutClosingDialogs(context: BrowserContext): void {
  const calm = (page: Page) =>
    page
      .addLocatorHandler(
        page.locator('[data-slot="dialog-backdrop"][data-ending-style]'),
        async () => {},
      )
      .catch(() => {});
  for (const page of context.pages()) void calm(page);
  context.on("page", (page) => void calm(page));
}

/** 試験ごとに、DB と Redis を空にしてから始める。終わったら、開いた画面を閉じる。 */
export const test = base.extend<{ cleanStack: undefined }>({
  // 初めから渡される画面（`page`）にも、同じ待ち方を付ける
  page: async ({ page }, use) => {
    waitOutClosingDialogs(page.context());
    await use(page);
  },
  cleanStack: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright の fixture は、1 つ目の引数を分割代入で書く決まり
    async ({}, use) => {
      await support("/reset");
      await use(undefined);
      // 試験が開いた画面は、ここで閉じる。開いたままだと、通話（映像の送り出し）が裏で続き、後の試験が遅くなる
      const contexts = [...opened];
      opened.clear();
      await Promise.all(contexts.map((context) => context.close().catch(() => {})));
    },
    { auto: true },
  ],
});

export { expect };

async function support(path: string): Promise<void> {
  const response = await fetch(SUPPORT_URL + path, { method: "POST" });
  if (!response.ok) {
    const why = await response.text().catch(() => "");
    throw new Error(`e2e の片付けが失敗: ${path} → ${response.status} ${why}`);
  }
}

/** 進行中のペアリングを、期限が切れたのと同じ状態にする。 */
export const expirePairings = () => support("/expire-pairings");

/** 作り物の Home Assistant の様子（開いている WebRTC のつなぎの数・これまでのつなぎの数・api からのつながりの数）。 */
export async function fakeHomeAssistant(): Promise<{
  openSessions: number;
  sessions: number;
  connections: number;
}> {
  return (await fetch(`${SUPPORT_URL}/home-assistant`)).json();
}

/** 作り物の HA で、カメラの状態を変える（"unavailable" で、HA でカメラが使えなくなる）。 */
export async function setHomeAssistantCameraState(entityId: string, state: string): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/home-assistant/state`, {
    method: "POST",
    body: JSON.stringify({ entityId, state }),
  });
  if (!response.ok) throw new Error(`HA のカメラの状態を変えられない: ${await response.text()}`);
}

/** 作り物の HA の、照明とスイッチの、いまの状態（state は on・off・unavailable）。 */
export async function homeAssistantSwitches(): Promise<
  Array<{ entityId: string; name: string; state: string }>
> {
  return (await fetch(`${SUPPORT_URL}/home-assistant/switches`)).json();
}

/** 作り物の HA で、照明・スイッチの状態を変える（"on"・"off"・"unavailable"）。HA で人が操作した時と同じ知らせが届く。 */
export const setHomeAssistantSwitchState = setHomeAssistantCameraState;

/** 作り物の HA が受けた、サービスの呼び出し（首振りの `onvif.ptz`）。 */
export async function homeAssistantServiceCalls(): Promise<
  Array<{
    domain: string;
    service: string;
    serviceData: Record<string, unknown>;
    target: Record<string, unknown> | null;
  }>
> {
  return (await fetch(`${SUPPORT_URL}/home-assistant/service-calls`)).json();
}

/** 作り物の HA が、サービスの呼び出し（首振り）を、全部しくじる（`on: false` で戻る）。 */
export async function failHomeAssistantServices(on: boolean): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/home-assistant/fail-services`, {
    method: "POST",
    body: JSON.stringify({ on }),
  });
  if (!response.ok) throw new Error(`HA の呼び出しを変えられない: ${await response.text()}`);
}

/**
 * 作り物の HA の、カメラの 1 枚（api が、車が家にあるかを確かめる時に取る絵）を決める。1 色の地に、四角を 1 つ置ける
 * （`@comu/fake-home-assistant` の `fakeCameraPicture`。色は [赤, 緑, 青]）。e2e の api の絵のモデルは、色の平均を出すだけの
 * 小さい物なので、「車がある時」「ない時」は、色で作り分ける。`null` は、絵を出せない事にする。試験の前の片付けで、灰色の絵に戻る。
 */
export async function setCameraSnapshot(
  entityId: string,
  picture: {
    color: readonly [number, number, number];
    box?: {
      x: number;
      y: number;
      width: number;
      height: number;
      color: readonly [number, number, number];
    };
    width?: number;
    height?: number;
  } | null,
): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/home-assistant/snapshot`, {
    method: "POST",
    body: JSON.stringify({ entityId, picture }),
  });
  if (!response.ok) throw new Error(`HA のカメラの絵を変えられない: ${await response.text()}`);
}

/** 作り物の HA が、開いている WebRTC のつなぎを、全部「失敗」で終える（カメラが落ちた時と同じ）。 */
export const failHomeAssistantSessions = () => support("/home-assistant/fail-sessions");

/** 作り物の LLM が受けた頼み（古い順。chat/completions の 1 回ずつ）。 */
export async function fakeLlmRequests(): Promise<
  Array<{
    authorization: string | null;
    model: string;
    messages: Array<{ role: string; content: string }>;
    /** `reasoning_effort`（どれだけ考えさせるか）。送られなければ null */
    effort: string | null;
  }>
> {
  return (await fetch(`${SUPPORT_URL}/llm/requests`)).json();
}

/**
 * 作り物の LLM の、これからの返事の仕方（試験の前の片付けで、「絵」に戻る）。
 * `words`＝絵でない字だけ、`error`＝失敗する、`hang`＝返事をしない、`unsafe`＝通してはいけない物の混じった絵、
 * `layouts`＝ホームの配置の案（決まった配置を順に。`@comu/fake-llm` の `fakeLayout`）、`bad-layouts`＝決まりに合わない配置。
 */
export async function setFakeLlmReply(
  mode: "pictures" | "wrapped" | "unsafe" | "layouts" | "bad-layouts" | "words" | "error" | "hang",
): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/llm/reply`, {
    method: "POST",
    body: JSON.stringify({ mode }),
  });
  if (!response.ok) throw new Error(`LLM の返事を変えられない: ${await response.text()}`);
}

/**
 * 作り物のカメラのページを開く。HA に来た WebRTC のつなぎに、このページが答え、動く絵を送る
 * （開いていないと、HA は、映像の無い、決まった answer を返す）。試験が終わると閉じる。
 */
export async function openCameraPeer(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  opened.add(context);
  const page = await context.newPage();
  await page.goto(`${FAKE_HOME_ASSISTANT_URL}/peer`);
  return page;
}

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
  closeAfterTest(context);
  return context.newPage();
}

// --- 行き先（キオスクは、左のレール。クライアントは、上の帯） ---
//
// 側は 2 つ（道で分かれる）:
//   キオスク（`/kiosk`。壁のタブレット）… レールに、ホーム・部屋（1 つずつ）・人・「その他」。ホームは掲示板（時計・天気・ニュース・写真）
//   クライアント（`/ui`。スマホ・パソコン）… 行き先は 4 つ（ホーム・部屋・人・設定）。ホームは、すぐ呼べる一覧。
//     部屋は、広い画面でも「部屋」の一覧から開く。「管理」と「その他」は、「設定」の面にまとまっている
// 下の道具は、名前は同じで、ページの道を見て、側ごとの操作をする。

/** スマホの幅か（48rem より狭い）。キオスクは、どの幅でも、左のレール（この幅では、枠ごと横に送れる）。 */
export function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? VIEWPORT.desktop.width) < 768;
}

/** キオスクの側（`/kiosk`。タブレット）のページか。ほかは、クライアント（`/ui`）。 */
export function isKiosk(page: Page): boolean {
  return new URL(page.url(), ORIGIN).pathname.startsWith("/kiosk");
}

/** 部屋を、「部屋」の一覧から開くページか（クライアントだけ。キオスクは、レールに部屋が並ぶ）。 */
function usesRoomIndex(page: Page): boolean {
  return !isKiosk(page);
}

/**
 * 面や板の、様子を言う所（役割は status。「つながっていません」「案 2 を、盤に置きました」など）。
 * 読み上げだけの、見えない status は、除く: 知らせ（Toast）の読み上げの所（ページに 1 つ、残る）と、
 * 進み具合を言うボタン（`ActionButton`）の中の所。
 */
export function statusOf(scope: Page | Locator): Locator {
  return scope
    .getByRole("status")
    .and(scope.locator(":not(button *):not([data-ui-sdk-announcer])"));
}

/**
 * ページの、誤りの知らせ（役割は alert）。知らせ（Toast）の、読み上げだけの、空の alert（ページに 1 つ、いつもある）は除く。
 * ページの全体から探す時に使う（板や行の中から探す時は、`getByRole("alert")` のままでよい）。
 */
export function alertOf(page: Page): Locator {
  return page.getByRole("alert").and(page.locator(":not([data-ui-sdk-announcer])"));
}

/**
 * 終わった知らせ（Toast。「保存しました」など）の言葉。画面の上の「知らせ」の所から探す
 * （同じ文が、読み上げ用の、見えない所にも入るので、ページの全体からは探さない）。
 * 知らせは、後ろに重なって残るので、同じ言葉が 2 つあっても、初めの 1 つを見る。
 */
export function toastOf(page: Page, text: string | RegExp): Locator {
  return page.getByRole("region", { name: "知らせ" }).getByText(text).first();
}

/** 行き先の並び（キオスクのレール、クライアントの上の帯）。どれも名前は「行き先」。 */
export function places(page: Page): Locator {
  return page.getByRole("navigation", { name: "行き先" });
}

/** 正規表現の中に、そのままの字として入れる。 */
function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 部屋を開くボタン。キオスクではレールの項目（名前は、部屋の名前に、いまの様子「呼べる」「通話中」などが続く）、
 * クライアントでは「部屋」の一覧の行（名前は部屋の名前、説明がいまの様子）。
 */
export function roomPlace(page: Page, room: string): Locator {
  if (usesRoomIndex(page)) {
    return page
      .getByRole("list", { name: "部屋" })
      .getByRole("button", { name: room, exact: true });
  }
  return places(page).getByRole("button", { name: new RegExp(`^${literal(room)}`) });
}

/**
 * ログインの画面（`/` を開くと、`/ui` へ送られる）から、試験用の IdP の利用者を選んでログインする。ログインすると「ホーム」が出る（そこで終わる）。
 * クライアントのホームは、すぐ呼べる一覧。部屋・人・設定（管理）は、`openRoom`・`openPeople`・`openManage`・`openMore` で開く。
 */
export async function login(page: Page, who: keyof typeof USERS): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: /^ログイン/ }).click();
  await page.getByRole("link", { name: USERS[who] }).click();
  await expect(page.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
  await expect(places(page)).toBeVisible();
}

/** 「ホーム」を開く（キオスクは、時計・天気予報・ニュース・写真・いまの様子。クライアントは、すぐ呼べる一覧）。 */
export async function openHome(page: Page): Promise<void> {
  await places(page).getByRole("button", { name: "ホーム", exact: true }).click();
  await expect(page.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
}

/**
 * 「部屋」の一覧（部屋の行と「放送・まとめて呼ぶ」）を開く。クライアントは、どの幅でも。
 * キオスクには、部屋の一覧は無い（部屋は、左のレールに並ぶ）。
 */
export async function openRooms(page: Page): Promise<void> {
  if (!usesRoomIndex(page))
    throw new Error("キオスクには、部屋の一覧は無い（レールの部屋を openRoom で開く）");
  await places(page).getByRole("button", { name: "部屋", exact: true }).click();
  await expect(page.getByRole("heading", { name: "部屋", exact: true, level: 1 })).toBeVisible();
}

/** 部屋の面の見出し（部屋の名前）。 */
export function roomHeading(page: Page, room: string): Locator {
  return page.getByRole("heading", { name: room, exact: true, level: 1 });
}

/**
 * 1 つの部屋の面を開く（その部屋の端末の行と、「放送・まとめて呼ぶ」）。
 * キオスクではレールの部屋を、クライアントでは「部屋」の一覧の行を押す。
 */
export async function openRoom(page: Page, room: string): Promise<void> {
  if (usesRoomIndex(page)) await openRooms(page);
  await roomPlace(page, room).click();
  await expect(roomHeading(page, room)).toBeVisible();
}

/** 「人」（いま comu を開いている人）を開く。行き先の名前には、人数が付くことがある。 */
export async function openPeople(page: Page): Promise<void> {
  await places(page).getByRole("button", { name: /^人/ }).click();
  await expect(page.getByRole("heading", { name: "つながっている人", level: 1 })).toBeVisible();
}

/** クライアントの「設定」の面（この画面の見え方・管理者には部屋と端末の管理・ログアウト）。 */
export function settingsFace(page: Page): Locator {
  return page.getByRole("region", { name: "設定", exact: true });
}

/** クライアントで、「設定」を開く（上の帯）。 */
export async function openSettings(page: Page): Promise<Locator> {
  await places(page).getByRole("button", { name: "設定", exact: true }).click();
  const face = settingsFace(page);
  await expect(face.getByRole("heading", { name: "設定", exact: true, level: 1 })).toBeVisible();
  return face;
}

/** 管理者の画面（クライアント）で、管理（部屋と端末を、追加する・変える）を開く。「設定」の面の中にある。 */
export async function openManage(page: Page): Promise<void> {
  await openSettings(page);
  await expect(page.getByRole("heading", { name: "部屋と端末の管理" })).toBeVisible();
}

/**
 * 管理者でない人の「設定」には、管理（部屋と端末・キオスクのホーム・地震の知らせ・家の音）が出ない。
 * 「設定」を開いて確かめる（「設定」の面で終わる）。
 */
export async function expectNoManage(page: Page): Promise<void> {
  const face = await openSettings(page);
  await expect(face.getByRole("button", { name: "ログアウト" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "部屋と端末の管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
}

/**
 * 文字サイズ・画面の色・色合いのある所。キオスクは「その他」のダイアログ（この端末の名前・つなぐ先も）、
 * クライアントは「設定」の面（ログアウトも）。
 */
export function moreDialog(page: Page): Locator {
  return isKiosk(page) ? page.getByRole("dialog", { name: "その他" }) : settingsFace(page);
}

/**
 * 文字サイズ・画面の色・色合いのある所を開く。キオスクは「その他」（レールのいちばん下）のダイアログ、
 * クライアントは「設定」の面。返すのは、その入れ物（閉じる時は、キオスクだけ `closeMore`）。
 */
export async function openMore(page: Page): Promise<Locator> {
  if (!isKiosk(page)) return openSettings(page);
  await places(page).getByRole("button", { name: "その他", exact: true }).click();
  const dialog = moreDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** `openMore` で開いた物を、片付ける。キオスクは、ダイアログを閉じる。クライアントの「設定」は面なので、何もしない。 */
export async function closeMore(page: Page): Promise<void> {
  if (isKiosk(page)) await closeDialog(page);
}

/** クライアントで、「設定」を開いて、「ログアウト」を押す。 */
export async function logout(page: Page): Promise<void> {
  const more = await openMore(page);
  await more.getByRole("button", { name: "ログアウト" }).click();
}

/**
 * タブレットの画面が出ている: 行き先があり、「その他」に、この端末の部屋と名前が出る（開いて確かめ、閉じる）。
 */
export async function expectTablet(tablet: Page, deviceName: string | RegExp): Promise<void> {
  await expect(places(tablet)).toBeVisible();
  const more = await openMore(tablet);
  await expect(more).toContainText("この端末");
  await expect(more).toContainText(deviceName);
  await closeDialog(tablet);
}

/** 管理（クライアントの「設定」の中）の、部屋の升の、カメラの行（押すと「カメラ「…」を変更」が開く）。 */
export function cameraRows(page: Page, room: string): Locator {
  return roomPanel(page, room)
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: /^カメラ「/ }) });
}

/**
 * 管理（クライアントの「設定」の中）の、部屋の升（見出しが部屋の名前。その部屋の端末・カメラの行と「変更」）。
 */
export function roomPanel(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

// --- 部屋の面（キオスクも、クライアントも、細い線で区切った行。どの行も article） ---

/**
 * 部屋の面の、端末（タブレット・カメラ・照明・スイッチ）の行。名前は端末の名前。いまの様子（「呼べる」「通話中」
 * 「この端末」「つながらない」「映せる」など）は、行の説明（accessible description）として読む。
 */
export function deviceCard(page: Page | Locator, name: string): Locator {
  return page.getByRole("article", { name, exact: true });
}

/** 部屋の面の、端末の行の全部（並んでいる順）。 */
export function deviceCards(page: Page): Locator {
  return page.getByRole("list", { name: "端末" }).getByRole("article");
}

/** タブレットの行の「呼ぶ」（そのタブレット 1 台だけを呼び出す）。呼べない時は押せず、行に理由が出る。 */
export function callButton(scope: Page | Locator, device: string): Locator {
  return scope.getByRole("button", { name: `「${device}」を呼び出す`, exact: true });
}

/** タブレットの行の「音」（そのタブレットで効果音を鳴らす。押すと「音を鳴らす」が開く）。 */
export function soundButton(scope: Page | Locator, device: string): Locator {
  return scope.getByRole("button", { name: `「${device}」で音を鳴らす`, exact: true });
}

/** カメラの行の「映す」（押すと、部屋の面が、そのカメラの映像の面に替わる）。 */
export function watchButton(scope: Page | Locator, camera: string): Locator {
  return scope.getByRole("button", { name: `カメラ「${camera}」を映す`, exact: true });
}

/**
 * 照明・スイッチの行の、切り替えるボタン。名前は「「〈名前〉」を〈する事〉」
 * （する事は「点ける」「消す」「入れる」「切る」。いまの様子の逆）。
 */
export function turnButton(scope: Page | Locator, name: string, verb: string): Locator {
  return scope.getByRole("button", { name: `「${name}」を${verb}`, exact: true });
}

/**
 * 部屋を開いて、タブレットの行の「呼ぶ」を押す。鳴るのは、そのタブレット 1 台だけ
 * （呼び出しが始まると、通話の画面になる）。
 */
export async function callTablet(page: Page, room: string, device: string): Promise<void> {
  await openRoom(page, room);
  await callButton(page, device).click();
}

/**
 * 部屋を開いて、カメラの行の「映す」を押す（映している間だけ、映像を受ける）。
 * 返すのは、カメラの面（`main`）。`closeCamera` で、部屋の面に戻る。
 */
export async function openCamera(page: Page, room: string, camera: string): Promise<Locator> {
  await openRoom(page, room);
  await watchButton(page, camera).click();
  await expect(page.getByRole("heading", { name: camera, exact: true, level: 1 })).toBeVisible();
  return page.getByRole("main");
}

/** カメラの面を閉じて、部屋の面に戻る（キオスクも、クライアントも、見出しの上の「〈部屋〉」＝「〈部屋〉に戻る」）。 */
export async function closeCamera(page: Page, room: string): Promise<void> {
  await page
    .getByRole("main")
    .getByRole("button", { name: `${room}に戻る`, exact: true })
    .click();
  await expect(roomHeading(page, room)).toBeVisible();
}

/** 「音を鳴らす」のダイアログ（サウンドパネル）。 */
export function soundDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: "音を鳴らす" });
}

/** 部屋を開いて、タブレットの行の「音」を押し、「音を鳴らす」（サウンドパネル）を開く。 */
export async function openSoundDialog(
  page: Page,
  tablet: { name: string; room: string },
): Promise<Locator> {
  await openRoom(page, tablet.room);
  await soundButton(page, tablet.name).click();
  const dialog = soundDialog(page);
  await expect(dialog.getByRole("region", { name: "サウンドパネル" })).toBeVisible();
  return dialog;
}

/** 開いているダイアログを、見出しの「閉じる」で閉じる。 */
export async function closeDialog(page: Page): Promise<void> {
  await page.getByRole("dialog").getByRole("button", { name: "閉じる" }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

// --- いまの様子 ---

/** キオスクの「いまの様子」の札（部屋の面の下の帯・縦に積んだホームの上）。押すと、ダイアログ「いまの様子」が開く。クライアントには無い。 */
export function nowPill(page: Page): Locator {
  return page.getByRole("button", { name: /^いまの様子：/ });
}

/** 「いまの様子」の札を押して、ダイアログ（続いている通話と「参加する」・端末の様子）を開く。 */
export async function openNow(page: Page): Promise<Locator> {
  await nowPill(page).click();
  const dialog = page.getByRole("dialog", { name: "いまの様子" });
  await expect(dialog).toBeVisible();
  return dialog;
}

// --- 放送・まとめて呼ぶ ---

/** 「放送・まとめて呼ぶ」（部屋を選んで、放送するか、まとめて呼び出す）のダイアログ。 */
export function startCallDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
}

/**
 * 「放送・まとめて呼ぶ」を開く。ボタンがあるのは、部屋の面の下の帯と、「部屋」の一覧と、クライアントのホーム。
 * `from` を渡すと、その部屋の面から開く。渡さず、いま出ていなければ、「部屋」の一覧（クライアント）か、
 * キオスクではレールのいちばん上の部屋を開いてから押す。
 */
export async function openStartCall(page: Page, from?: string): Promise<Locator> {
  const button = page.getByRole("button", { name: "放送・まとめて呼ぶ" });
  if (from !== undefined) await openRoom(page, from);
  else if (!(await button.isVisible())) {
    if (usesRoomIndex(page)) await openRooms(page);
    // キオスクのレールの並び: ホーム・部屋…・人。2 つ目が、いちばん上の部屋
    else await places(page).getByRole("button").nth(1).click();
  }
  await button.click();
  const dialog = startCallDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/**
 * 「放送・まとめて呼ぶ」を開き、することと部屋を選んで、始める。部屋を選ぶと、その部屋のタブレットの全部が鳴る。
 */
export async function startTogether(
  page: Page,
  kind: "放送する" | "通話する",
  rooms: string[] | "家じゅう",
): Promise<void> {
  const dialog = await openStartCall(page);
  await dialog.getByRole("radio", { name: new RegExp(`^${kind}`) }).check();
  if (rooms === "家じゅう") await dialog.getByRole("checkbox", { name: /^家じゅう/ }).check();
  else for (const room of rooms) await dialog.getByRole("checkbox", { name: room }).check();
  await dialog
    .getByRole("button", { name: kind === "放送する" ? "放送を始める" : "呼び出す" })
    .click();
}

/**
 * 管理者が部屋に入れた画像（無い時は、これは 0 個）。
 * 出るのは、管理の部屋の見出しの右（小さな四角）と、「放送・まとめて呼ぶ」の部屋の札（開いている時）。
 */
export function roomPhoto(page: Page, name: string): Locator {
  const choice = startCallDialog(page)
    .locator("label")
    .filter({ has: page.getByRole("checkbox", { name, exact: true }) });
  return roomPanel(page, name).or(choice).locator("img");
}

/** 画像が、絵として開けて、見えているか。返すのは、元の大きさ（px）。 */
export async function expectPhotoShown(photo: Locator): Promise<{ width: number; height: number }> {
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).not.toBe(0);
  return photo.evaluate((img: HTMLImageElement) => ({
    width: img.naturalWidth,
    height: img.naturalHeight,
  }));
}

/** 試験に使う画像（PNG）を、ブラウザに描かせて作る。 */
export async function drawPng(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ({ w, h }) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext("2d");
      if (context === null) throw new Error("canvas が使えない");
      const sky = context.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, "#ffd166");
      sky.addColorStop(1, "#3a86ff");
      context.fillStyle = sky;
      context.fillRect(0, 0, w, h);
      return canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
    },
    { w: width, h: height },
  );
  return Buffer.from(base64, "base64");
}

/** 試験に使う音（WAV。決めた長さの、1 つの高さの音）を作る。 */
export function makeWav(seconds: number, hz = 660): Buffer {
  const rate = 8_000;
  const samples = Math.round(seconds * rate);
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  // 圧縮していない（PCM）・1 つの声・16 ビット
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 8_000), 44 + i * 2);
  }
  return wav;
}

/** 端末の 1 行（管理の部屋の面の中）。部屋の面（端末の大きなカード）では、`deviceCard` を使う。 */
export function deviceRow(page: Page, room: string, device: string) {
  return roomPanel(page, room).getByRole("listitem").filter({ hasText: device });
}

/**
 * 管理者の画面で、部屋を追加する。入口は、管理（「設定」の中）。
 * `from` が "here" の時は、いま出ている画面のボタンから（部屋がまだ無い時の、ホームと「部屋」の一覧の案内）。
 */
export async function addRoom(
  page: Page,
  name: string,
  from: "manage" | "here" = "manage",
): Promise<void> {
  if (from === "manage") await openManage(page);
  await page.getByRole("button", { name: "部屋を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋を追加" });
  await dialog.getByLabel("部屋の名前").fill(name);
  await dialog.getByRole("button", { name: "追加する" }).click();
  await expect(toastOf(page, `部屋「${name}」を追加しました`)).toBeVisible();
  // 管理では部屋の面、「部屋」の一覧では行に出る
  await expect(from === "manage" ? roomPanel(page, name) : roomPlace(page, name)).toBeVisible();
}

/**
 * 管理の「端末を追加」を開き、足す物（タブレットか、Home Assistant の機器）を選んだ所のダイアログを返す。
 * もう開いていれば、そのまま。「端末を追加」（選ぶ所）が開いていれば、そこから選ぶ。
 */
export async function openAddDevice(page: Page, kind: "タブレット" | "Home Assistant の機器") {
  const target = page.getByRole("dialog", { name: `${kind}を追加` });
  if (await target.isVisible()) return target;
  const chooser = page.getByRole("dialog", { name: "端末を追加" });
  if (!(await chooser.isVisible())) {
    await openManage(page);
    await page.getByRole("button", { name: "端末を追加" }).click();
  }
  await chooser.getByRole("button", { name: kind, exact: true }).click();
  await expect(target).toBeVisible();
  return target;
}

/** 管理者の画面で、管理の「端末を追加」→「タブレット」を開き、番号・名前・部屋を入れて「登録する」を押す。 */
export async function submitAddDevice(
  page: Page,
  device: { code: string; name: string; room: string },
): Promise<void> {
  const dialog = await openAddDevice(page, "タブレット");
  await dialog.getByLabel("タブレットに出ている番号").fill(device.code);
  await dialog.getByLabel("端末の名前").fill(device.name);
  await dialog.getByLabel("置く部屋").selectOption({ label: device.room });
  await dialog.getByRole("button", { name: "登録する" }).click();
}

/** タブレットで登録を始め（キオスク `/kiosk` を開く）、画面に出た 6 桁の番号を読む。 */
export async function startRegistration(tablet: Page): Promise<string> {
  await tablet.goto("/kiosk");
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

/** タブレットで番号を出し、管理者の画面でその番号を入れて、登録を済ませる。タブレットは、ホームが出た所で終わる。 */
export async function registerTablet(
  admin: Page,
  tablet: Page,
  device: { name: string; room: string },
): Promise<void> {
  const code = await startRegistration(tablet);
  await submitAddDevice(admin, { code, ...device });
  await expect(toastOf(admin, `端末「${device.name}」を登録しました`)).toBeVisible();
  await expectTablet(tablet, device.name);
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

/** 管理者としてログイン済みのページから、部屋に画像を入れる。 */
export async function seedRoomImage(admin: Page, roomId: string, png: Buffer): Promise<void> {
  const response = await admin.request.put(`/api/rooms/${roomId}/image`, {
    headers: { ...json, "content-type": "image/png" },
    data: png,
  });
  expect(response.status()).toBe(200);
}

/**
 * 管理者としてログイン済みのページから、端末を登録する（タブレットの側の手順も api で済ませる）。
 * 返る端末トークンを持ったページが、そのタブレットになる（`openTablet`）。
 */
export async function seedDevice(
  admin: Page,
  device: { name: string; room: Room },
): Promise<{ deviceToken: string }> {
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
  const { deviceToken } = await claimed.json();
  expect(deviceToken).toEqual(expect.any(String));
  return { deviceToken };
}

/**
 * 登録済みのタブレットとして、新しいブラウザでホームを開く（登録の手順は api で済ませる）。
 * 登録の画面そのものは acceptance.spec.ts が確かめているので、通話の試験では手順を省く。
 * ホームが出て、レールの、この端末の部屋に「ここ」と出た所で終わる。
 */
export async function openTablet(
  browser: Browser,
  admin: Page,
  device: { name: string; room: Room },
  options: {
    colorScheme?: "light" | "dark";
    prepare?: (page: Page) => Promise<unknown>;
  } = {},
): Promise<Page> {
  const { deviceToken } = await seedDevice(admin, device);
  const tablet = await openPage(browser, "tablet", options.colorScheme);
  await options.prepare?.(tablet);
  // 端末トークンは、タブレットが自分で保存している物（src/device-token.ts と同じ鍵）
  await tablet.goto("/");
  await tablet.evaluate((token) => localStorage.setItem("comu.deviceToken", token), deviceToken);
  await tablet.goto("/");
  await expect(tablet.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
  await expect(roomPlace(tablet, device.room.name)).toContainText("ここ");
  return tablet;
}

// --- 通話 ---

/** 映像がつながるまで（LiveKit につなぎ、相手の映像が流れ始めるまで）に待つ長さ。 */
export const MEDIA = { timeout: 20_000 };

/** 映像（名前の付いた `<video>`）。相手は部屋か人の名前、自分は「こちら」。 */
export function videoOf(page: Page, name: string): Locator {
  return page.getByLabel(`${name}の映像`, { exact: true });
}

/** 映像が本当に流れている: 絵の大きさが分かっていて、再生の時刻が進んでいる。 */
export async function expectPlaying(video: Locator): Promise<void> {
  await expect(video).toBeVisible(MEDIA);
  const width = () => video.evaluate((element: HTMLVideoElement) => element.videoWidth);
  const time = () => video.evaluate((element: HTMLVideoElement) => element.currentTime);
  await expect.poll(width, MEDIA).toBeGreaterThan(0);
  const before = await time();
  await expect.poll(time, MEDIA).toBeGreaterThan(before);
}
