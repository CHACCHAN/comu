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
}

/** 試験ごとに、DB と Redis を空にしてから始める。終わったら、開いた画面を閉じる。 */
export const test = base.extend<{ cleanStack: undefined }>({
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

/** 作り物の HA が、開いている WebRTC のつなぎを、全部「失敗」で終える（カメラが落ちた時と同じ）。 */
export const failHomeAssistantSessions = () => support("/home-assistant/fail-sessions");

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
  opened.add(context);
  return context.newPage();
}

/** 開いた直後に出しておくタブ。通話や管理の試験は「部屋」から、ホームの画面の試験は「ホーム」から始める。 */
type StartTab = "home" | "rooms";

/**
 * 入口の画面から、試験用の IdP の利用者を選んでログインする。
 * ログインすると「ホーム」が出る。`tab` が "rooms"（既定）の時は、続けて「部屋」のタブを開く。
 */
export async function login(
  page: Page,
  who: keyof typeof USERS,
  tab: StartTab = "rooms",
): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: /^ログイン/ }).click();
  await page.getByRole("link", { name: USERS[who] }).click();
  await expect(page.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
  if (tab === "rooms") await openRooms(page);
}

/** 「部屋」のタブ（部屋ごとの段に並ぶ端末のタイルと、「放送・まとめて呼ぶ」）を開く。 */
export async function openRooms(page: Page): Promise<void> {
  await page.getByRole("tab", { name: "部屋" }).click();
  await expect(page.getByRole("heading", { name: "部屋と端末", exact: true })).toBeVisible();
}

/** 「人」のタブ（いま comu を開いている人）を開く。タブの名前には、人数が付くことがある。 */
export async function openPeople(page: Page): Promise<void> {
  await page.getByRole("tab", { name: /^人/ }).click();
  await expect(page.getByRole("heading", { name: "つながっている人" })).toBeVisible();
}

/** 「ホーム」のタブ（時計・天気予報・ニュース・写真・いまの様子）を開く。 */
export async function openHome(page: Page): Promise<void> {
  await page.getByRole("tab", { name: "ホーム" }).click();
  await expect(page.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
}

/** タブレットの画面が出ている: 上の帯に、その端末の名前がある。 */
export async function expectTablet(tablet: Page, deviceName: string | RegExp): Promise<void> {
  await expect(tablet.getByRole("banner")).toContainText(deviceName);
}

/**
 * 「管理」のタブの、部屋の面（名札の付いた 1 枚。その部屋の端末と「変更」）。
 * 「部屋」のタブの部屋の段（`roomSection`）と、役割も名前も同じ。どちらが見つかるかは、開いているタブで決まる。
 */
export function roomPanel(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

/**
 * 「部屋」のタブの、1 つの部屋の段。見出しは部屋の表札で、その下に、その部屋の端末（タブレット・カメラ）のタイルが並ぶ。
 * 端末の無い部屋は、そのことを言う 1 行だけ。
 */
export function roomSection(page: Page, room: string): Locator {
  return page.getByRole("region", { name: room, exact: true });
}

/**
 * 部屋の段の中の、タブレットのタイル（押すと開く）。いまの様子（「つながっています」「通話中」
 * 「さっきから、つながっていません」など）は、タイルの説明（accessible description）として読む。
 */
export function tabletTile(page: Page, room: string, device: string): Locator {
  return roomSection(page, room).getByRole("button", {
    name: `タブレット「${device}」を開く`,
    exact: true,
  });
}

/** 部屋の段の中の、カメラのタイル（押すと開く）。いまの様子（「映せます」「いまは映せません」）は、タイルの説明として読む。 */
export function cameraTile(page: Page, room: string, camera: string): Locator {
  return roomSection(page, room).getByRole("button", {
    name: `カメラ「${camera}」を開く`,
    exact: true,
  });
}

/** 開いたタブレット（置いてある部屋・いまの様子と、「呼び出す」「音を鳴らす」）。名前は、端末の名前。 */
export function tabletDialog(page: Page, device: string): Locator {
  return page.getByRole("dialog", { name: device, exact: true });
}

/** 開いたカメラ（置いてある部屋・いまの様子と、映像）。名前は、カメラの名前。 */
export function cameraDialog(page: Page, camera: string): Locator {
  return page.getByRole("dialog", { name: camera, exact: true });
}

/** 「部屋」のタブで、タブレットのタイルを押して開く。 */
export async function openTabletTile(page: Page, room: string, device: string): Promise<Locator> {
  await tabletTile(page, room, device).click();
  const dialog = tabletDialog(page, device);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** 「部屋」のタブで、カメラのタイルを押して開く（開いている間だけ、映像を受ける）。 */
export async function openCameraTile(page: Page, room: string, camera: string): Promise<Locator> {
  await cameraTile(page, room, camera).click();
  const dialog = cameraDialog(page, camera);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** 開いたタブレットの「呼び出す」。呼び出せない時は出ず、代わりに理由が出る。 */
export function callButton(scope: Page | Locator, device: string): Locator {
  return scope.getByRole("button", { name: `「${device}」を呼び出す`, exact: true });
}

/** 開いたタブレットの「音を鳴らす」（押すと、同じ所がサウンドパネルになる）。 */
export function soundButton(scope: Page | Locator, device: string): Locator {
  return scope.getByRole("button", { name: `「${device}」で音を鳴らす`, exact: true });
}

/**
 * タブレットを開いて、「呼び出す」を押す。鳴るのは、そのタブレット 1 台だけ
 * （呼び出しが始まると、開いたタブレットは閉じ、通話の画面になる）。
 */
export async function callTablet(page: Page, room: string, device: string): Promise<void> {
  const dialog = await openTabletTile(page, room, device);
  await callButton(dialog, device).click();
}

/** 開いているダイアログを、見出しの「閉じる」で閉じる。 */
export async function closeDialog(page: Page): Promise<void> {
  await page.getByRole("dialog").getByRole("button", { name: "閉じる" }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** 「放送・まとめて呼ぶ」（部屋を選んで、放送するか、まとめて呼び出す）のダイアログ。 */
export function startCallDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
}

/** 「部屋」のタブの「放送・まとめて呼ぶ」を開く。 */
export async function openStartCall(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "放送・まとめて呼ぶ" }).click();
  const dialog = startCallDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/**
 * 「放送・まとめて呼ぶ」を開き、することと部屋を選んで、始める。部屋を選ぶと、その部屋のタブレットの全部が鳴る
 * （部屋をまとめて呼ぶのは、ここからだけ）。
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
 * 管理者が部屋に入れた画像（無い時は、名前から選んだ絵が出ていて、これは 0 個）。
 * 出るのは、「管理」のタブの部屋の面と、「放送・まとめて呼ぶ」の部屋の札（開いている時）。
 * 「部屋」のタブの部屋の段には、出ない。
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

/** 端末の 1 行（「管理」のタブの部屋の面の中）。「部屋」のタブでは、`tabletTile` を使う。 */
export function deviceRow(page: Page, room: string, device: string) {
  return roomPanel(page, room).getByRole("listitem").filter({ hasText: device });
}

/** 管理者の画面で、「管理」のタブ（部屋と端末を、追加する・変える）を開く。 */
export async function openManage(page: Page): Promise<void> {
  await page.getByRole("tab", { name: "管理" }).click();
  await expect(page.getByRole("heading", { name: "部屋と端末の管理" })).toBeVisible();
}

/**
 * 管理者の画面で、部屋を追加する。入口は「管理」のタブ。
 * `from` が "home" の時は、いま出ている画面のボタンから（部屋がまだ無い時の、「部屋」のタブの案内）。
 */
export async function addRoom(
  page: Page,
  name: string,
  from: "manage" | "home" = "manage",
): Promise<void> {
  if (from === "manage") await openManage(page);
  await page.getByRole("button", { name: "部屋を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋を追加" });
  await dialog.getByLabel("部屋の名前").fill(name);
  await dialog.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByText(`部屋「${name}」を追加しました`)).toBeVisible();
  // 「管理」のタブでは部屋の面、「部屋」のタブでは部屋の段に出る
  await expect(from === "manage" ? roomPanel(page, name) : roomSection(page, name)).toBeVisible();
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

/** 管理者の画面で、「管理」のタブの「端末を追加」→「タブレット」を開き、番号・名前・部屋を入れて「登録する」を押す。 */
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

/** タブレットで番号を出し、管理者の画面でその番号を入れて、登録を済ませる。タブレットは「部屋」のタブまで進める。 */
export async function registerTablet(
  admin: Page,
  tablet: Page,
  device: { name: string; room: string },
): Promise<void> {
  const code = await startRegistration(tablet);
  await submitAddDevice(admin, { code, ...device });
  await expect(admin.getByText(`端末「${device.name}」を登録しました`)).toBeVisible();
  await expectTablet(tablet, device.name);
  await openRooms(tablet);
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
 */
export async function openTablet(
  browser: Browser,
  admin: Page,
  device: { name: string; room: Room },
  options: {
    colorScheme?: "light" | "dark";
    prepare?: (page: Page) => Promise<unknown>;
    /** 開いた直後に出しておくタブ（既定は「部屋」）。 */
    tab?: StartTab;
  } = {},
): Promise<Page> {
  const { deviceToken } = await seedDevice(admin, device);
  const tablet = await openPage(browser, "tablet", options.colorScheme);
  await options.prepare?.(tablet);
  // 端末トークンは、タブレットが自分で保存している物（src/device-token.ts と同じ鍵）
  await tablet.goto("/");
  await tablet.evaluate((token) => localStorage.setItem("comu.deviceToken", token), deviceToken);
  await tablet.goto("/");
  await expectTablet(tablet, device.name);
  if ((options.tab ?? "rooms") === "rooms") await openRooms(tablet);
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
