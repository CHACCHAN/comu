/**
 * 見た目を確かめるための道具（試験ではない）。
 *
 * Vite を空いているポートで動かし、`/api/*` には作りものの返事を返して、各画面の写真を撮る。
 * 合図（WebSocket）も作りもので、つながっている端末の一覧（`hello`）と、画面ごとに決めた通話の合図を返す。
 * 通話の映像も作りもの（LiveKit にはつながない。src/calls/preview-media.ts が、その場で描いた絵を流す）。
 * api を通していないので、これで「動く」ことは確かめられない。動きの確認は、本物の api を使う e2e で行う。
 *
 *   bun e2e/design-preview/shoot.ts            全部の画面
 *   bun e2e/design-preview/shoot.ts pair home  名前にその字を含む画面だけ
 *
 * 写真は `e2e/design-preview/shots/<画面>.<大きさ>.<明暗>.png` に出る（git には入れない）。
 */
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium, type Page, type Route } from "@playwright/test";
import { createServer } from "vite";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, "../..");
const SHOTS = join(HERE, "shots");
// 同時に 2 つ動かす時は、`SHOOT_PORT` で分ける
const PORT = Number(process.env.SHOOT_PORT ?? 5199);
/** 動きを確かめる時（`SHOOT_FRAMES=8`）: 操作の直後から、続けて撮る枚数（`<写真>.f0.png`…）。 */
const FRAMES = Number(process.env.SHOOT_FRAMES ?? 0);
const ORIGIN = `http://127.0.0.1:${PORT}`;

const VIEWPORTS = {
  tablet: { width: 1280, height: 800 },
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;
const SCHEMES = ["light", "dark"] as const;

// --- 作りものの返事（packages/shared のスキーマに合わせる） ---

const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

const ROOM = {
  living: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a01",
  kitchen: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a02",
  kids: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a03",
  study: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a04",
};
const DEVICE = {
  living: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f601",
  tv: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f602",
  kitchen: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f603",
  kids: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f604",
};

const rooms = [
  { id: ROOM.kitchen, name: "キッチン", imageVersion: null, createdAt: iso(40 * 24 * HOUR) },
  { id: ROOM.kids, name: "こども部屋", imageVersion: null, createdAt: iso(40 * 24 * HOUR) },
  { id: ROOM.study, name: "書斎", imageVersion: null, createdAt: iso(2 * 24 * HOUR) },
  { id: ROOM.living, name: "リビング", imageVersion: null, createdAt: iso(40 * 24 * HOUR) },
];
const devices = [
  {
    id: DEVICE.living,
    name: "リビングのタブレット",
    roomId: ROOM.living,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: iso(20_000),
    createdAt: iso(40 * 24 * HOUR),
  },
  {
    id: DEVICE.tv,
    name: "テレビの横",
    roomId: ROOM.living,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: iso(3 * HOUR + 5 * MIN),
    createdAt: iso(30 * 24 * HOUR),
  },
  {
    id: DEVICE.kitchen,
    name: "キッチンのタブレット",
    roomId: ROOM.kitchen,
    autoAnswer: true,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: iso(26 * HOUR),
    createdAt: iso(30 * 24 * HOUR),
  },
  {
    id: DEVICE.kids,
    name: "こども部屋のタブレット",
    roomId: ROOM.kids,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: null,
    createdAt: iso(HOUR),
  },
];

const admin = {
  kind: "user",
  userId: "3e9a1c52-7b84-4d16-a2f0-5c6d7e8f9a01",
  name: "田中 あきら",
  email: "akira@example.com",
  isAdmin: true,
};
const member = { ...admin, name: "田中 みのり", isAdmin: false };
const tablet = {
  kind: "device",
  deviceId: DEVICE.living,
  name: "リビングのタブレット",
  roomId: ROOM.living,
};

/** いまつながっている端末（リビングとキッチンのタブレット）。 */
const ONLINE = [DEVICE.living, DEVICE.kitchen];
/** 通話の画面のための、つながっている端末（こども部屋も）。 */
const ONLINE_MORE = [...ONLINE, DEVICE.kids];

type Reply = { status?: number; body?: unknown };
/** 返事。関数にすると、リクエストのヘッダを見て返事を変えられる（登録した直後の `GET /api/me` など）。 */
type Api = Record<
  string,
  // "hang" は、返事をしない（返事を待っている途中の画面を撮る）
  Reply | "abort" | "hang" | ((headers: Record<string, string>) => Reply)
>;

const error = (status: number, code: string): Reply => ({
  status,
  body: { error: { code, message: "preview" } },
});

/** よく使う返事の組。画面ごとに、上書きして使う。 */
function apiFor(principal: unknown, overrides: Api = {}): Api {
  return {
    "GET /api/me": { body: { principal } },
    "GET /api/rooms": { body: { rooms } },
    "GET /api/devices": { body: { devices } },
    "GET /api/sounds": { body: { sounds: [] } },
    "POST /api/realtime/ticket": {
      body: { ticket: "preview-ticket", expiresAt: new Date(now + 30_000).toISOString() },
    },
    "GET /api/calls/current": { body: { call: null } },
    ...overrides,
  };
}

const pairingStarted: Reply = {
  status: 201,
  body: {
    code: "482913",
    pairingSecret: "preview-secret",
    expiresAt: new Date(now + 10 * MIN).toISOString(),
  },
};

// --- 作りものの通話 ---

const CALL = "5a0c7d1e-2b3f-4a60-9c81-d2e3f4a5b601";
/** 通話の中の 1 人ずつの id（LiveKit の中での名乗り）。 */
const PARTY = {
  member: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e501",
  living: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e502",
  kitchen: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e503",
  kids: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e504",
};

type State = "ringing" | "joined" | "declined" | "missed" | "left";
type Party = { who: keyof typeof PARTY; state?: State; autoJoin?: boolean };

function party({ who, state, autoJoin = false }: Party, role: "caller" | "callee") {
  const base = {
    id: PARTY[who],
    role,
    autoJoin,
    state: state ?? (role === "caller" ? "joined" : "ringing"),
  };
  if (who === "member") {
    return {
      ...base,
      deviceId: null,
      userId: member.userId,
      name: member.name,
      roomId: null,
      roomName: null,
    };
  }
  const device = devices.find((d) => d.id === DEVICE[who]);
  const room = rooms.find((r) => r.id === device?.roomId);
  return {
    ...base,
    deviceId: DEVICE[who],
    userId: null,
    name: device?.name ?? "",
    roomId: room?.id ?? null,
    roomName: room?.name ?? null,
  };
}

function callOf(options: {
  kind?: "call" | "broadcast";
  caller: Party;
  callees: Party[];
  ended?: "hung_up" | "cancelled" | "declined" | "no_answer" | "failed";
}) {
  const callees = options.callees.map((callee) => party(callee, "callee"));
  const active = callees.some((callee) => callee.state === "joined");
  return {
    id: CALL,
    kind: options.kind ?? "call",
    status: options.ended ? "ended" : active ? "active" : "ringing",
    endReason: options.ended ?? null,
    participants: [party(options.caller, "caller"), ...callees],
    createdAt: iso(5_000),
    ringUntil: new Date(now + 40_000).toISOString(),
    answeredAt: active ? iso(1_000) : null,
    endedAt: options.ended ? iso(0) : null,
  };
}

/** 作りものの映像（src/calls/preview-media.ts）に渡す、相手の様子。 */
type MediaScript = {
  remotes?: Array<{ id: string; camera?: boolean; mic?: boolean; speaking?: boolean }>;
  /** こちらの声が出ている。 */
  speaking?: boolean;
  link?: "connected" | "reconnecting";
  audioBlocked?: boolean;
  mic?: "on" | "off" | "unavailable";
  camera?: "on" | "off" | "unavailable";
};

/** `POST /api/calls`・`answer` の返事。 */
function joined(call: unknown, script: MediaScript = {}, canPublish = true, status = 200): Reply {
  return {
    status,
    body: { call, media: { url: "preview:", token: JSON.stringify(script), canPublish } },
  };
}

const ANSWER = `POST /api/calls/${CALL}/answer`;
const callMessage = (call: unknown) => ({ type: "call", call });

const memberCallsLiving = callOf({ caller: { who: "member" }, callees: [{ who: "living" }] });
const memberCallsTwo = callOf({
  caller: { who: "member" },
  callees: [{ who: "living" }, { who: "kids" }],
});
const kitchenCallsLiving = callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }] });
const kitchenTalksToLiving = callOf({
  caller: { who: "kitchen" },
  callees: [{ who: "living", state: "joined" }],
});
/** 自動で出る端末への呼び出し（鳴らさずに、ひとりでに入る）。 */
const kitchenCallsLivingAuto = callOf({
  caller: { who: "kitchen" },
  callees: [{ who: "living", autoJoin: true }],
});
const kitchenStartsBroadcast = callOf({
  kind: "broadcast",
  caller: { who: "kitchen" },
  callees: [
    { who: "living", autoJoin: true },
    { who: "kids", autoJoin: true },
  ],
});
const kitchenBroadcasts = callOf({
  kind: "broadcast",
  caller: { who: "kitchen" },
  callees: [
    { who: "living", state: "joined", autoJoin: true },
    { who: "kids", state: "joined", autoJoin: true },
  ],
});

// --- 撮る画面 ---

type Scene = {
  name: string;
  path: string;
  api: Api;
  /** 端末トークンを持った状態（登録済みのタブレット）で開く。 */
  deviceToken?: boolean;
  /** 合図（WebSocket）でつながっている端末。"down" は、サーバーとつながらない。既定は `ONLINE`。 */
  online?: string[] | "down";
  /** 合図がつながった直後に、サーバーから届くメッセージ（通話の呼び出しなど）。 */
  push?: unknown[];
  /** 文字サイズ（画面の下の帯で選ぶ物。ブラウザが覚えている）。既定は「標準」。 */
  textSize?: "large";
  /** 写真を撮る前にする操作。 */
  act?: (page: Page) => Promise<void>;
};

const open = (label: string) => (page: Page) => page.getByRole("button", { name: label }).click();
/** 管理のタブ（部屋と端末を、追加する・変える）を開く。 */
const manage = (page: Page) => page.getByRole("tab", { name: "管理" }).click();
/** 管理のタブを開いてから、ボタンを押す。 */
const manageThen = (label: string) => async (page: Page) => {
  await manage(page);
  await open(label)(page);
};

const SCENES: Scene[] = [
  { name: "welcome", path: "/", api: apiFor(null) },
  { name: "welcome-login-failed", path: "/?login=failed", api: apiFor(null) },
  { name: "welcome-large", path: "/", api: apiFor(null), textSize: "large" },
  {
    name: "unreachable",
    path: "/",
    api: { "GET /api/me": "abort" },
    // 何度かやり直してから、届かない画面になる
    act: (page) => page.getByText("いまは使えません").waitFor(),
  },

  { name: "home-admin", path: "/", api: apiFor(admin) },
  { name: "home-member", path: "/", api: apiFor(member) },
  {
    name: "home-admin-empty",
    path: "/",
    api: apiFor(admin, {
      "GET /api/rooms": { body: { rooms: [] } },
      "GET /api/devices": { body: { devices: [] } },
    }),
  },
  {
    name: "home-member-empty",
    path: "/",
    api: apiFor(member, {
      "GET /api/rooms": { body: { rooms: [] } },
      "GET /api/devices": { body: { devices: [] } },
    }),
  },
  {
    name: "home-list-error",
    path: "/",
    api: apiFor(admin, { "GET /api/rooms": "abort", "GET /api/devices": "abort" }),
    act: (page) => page.getByRole("button", { name: "もう一度試す" }).waitFor(),
  },

  { name: "manage", path: "/", api: apiFor(admin), act: manage },
  {
    name: "manage-empty",
    path: "/",
    api: apiFor(admin, {
      "GET /api/rooms": { body: { rooms: [] } },
      "GET /api/devices": { body: { devices: [] } },
    }),
    act: manage,
  },
  { name: "home-member-large", path: "/", api: apiFor(member), textSize: "large" },
  {
    name: "home-now-open",
    path: "/",
    api: apiFor(member),
    // 狭い画面でだけ、たたんである「いまの様子」を開く
    act: async (page) => {
      const strip = page.getByRole("button", { name: /^いまの様子/ });
      if (await strip.isVisible()) await strip.click();
    },
  },

  { name: "dialog-add-room", path: "/", api: apiFor(admin), act: manageThen("部屋を追加") },
  {
    name: "dialog-add-room-taken",
    path: "/",
    api: apiFor(admin, { "POST /api/rooms": error(409, "room_name_taken") }),
    act: async (page) => {
      await manageThen("部屋を追加")(page);
      await page.getByLabel("部屋の名前").fill("リビング");
      await page.getByRole("button", { name: "追加する" }).click();
    },
  },
  {
    name: "dialog-edit-room-in-use",
    path: "/",
    api: apiFor(admin),
    act: manageThen("部屋「リビング」を変更"),
  },
  {
    name: "dialog-edit-room",
    path: "/",
    api: apiFor(admin),
    act: manageThen("部屋「書斎」を変更"),
  },
  {
    name: "dialog-delete-room",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await manageThen("部屋「書斎」を変更")(page);
      await open("この部屋を削除する")(page);
    },
  },
  { name: "dialog-add-device", path: "/", api: apiFor(admin), act: manageThen("端末を追加") },
  {
    name: "dialog-add-device-wrong-code",
    path: "/",
    api: apiFor(admin, { "POST /api/pairing/approve": error(404, "pairing_not_found") }),
    act: async (page) => {
      await manageThen("端末を追加")(page);
      await page.getByLabel("タブレットに出ている番号").fill("１２３ ４５６");
      await page.getByLabel("端末の名前").fill("書斎のタブレット");
      await page.getByLabel("置く部屋").selectOption({ label: "書斎" });
      await page.getByRole("button", { name: "登録する" }).click();
    },
  },
  {
    name: "dialog-add-device-invalid",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await manageThen("端末を追加")(page);
      await page.getByRole("button", { name: "登録する" }).click();
    },
  },
  {
    name: "dialog-edit-device",
    path: "/",
    api: apiFor(admin),
    act: manageThen("端末「テレビの横」を変更"),
  },
  {
    name: "dialog-delete-device",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await manageThen("端末「テレビの横」を変更")(page);
      await open("この端末を削除する")(page);
    },
  },
  {
    name: "toast-room-added",
    path: "/",
    api: apiFor(admin, {
      "POST /api/rooms": {
        status: 201,
        body: { room: { id: ROOM.study, name: "書斎", imageVersion: null, createdAt: iso(0) } },
      },
    }),
    act: async (page) => {
      await manageThen("部屋を追加")(page);
      await page.getByLabel("部屋の名前").fill("書斎");
      await page.getByRole("button", { name: "追加する" }).click();
    },
  },

  {
    name: "home-connection-lost",
    path: "/",
    api: apiFor(admin),
    online: "down",
    act: (page) => page.getByText("サーバーとつながっていません").waitFor(),
  },

  { name: "tablet-home", path: "/", api: apiFor(tablet), deviceToken: true },
  {
    name: "tablet-home-large",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    textSize: "large",
  },
  {
    name: "tablet-home-connection-lost",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    online: "down",
    act: (page) => page.getByText("サーバーとつながっていません").waitFor(),
  },

  {
    name: "pair",
    path: "/pair",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": { body: { status: "pending" } },
    }),
  },
  {
    name: "pair-large",
    path: "/pair",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": { body: { status: "pending" } },
    }),
    textSize: "large",
  },
  {
    // 登録できた時の、喜びの画面（少しすると、ホームへ移る）
    name: "pair-done",
    path: "/pair",
    api: {
      ...apiFor(null, {
        "POST /api/pairing": pairingStarted,
        "POST /api/pairing/claim": {
          body: { status: "approved", deviceToken: "preview-token", device: devices[0] },
        },
      }),
      // 端末トークンを受け取ったあとは、登録済みのタブレットとして答える
      "GET /api/me": (headers) => ({
        body: { principal: headers.authorization ? tablet : null },
      }),
    },
    act: (page) => page.getByRole("heading", { name: "登録できました" }).waitFor(),
  },
  {
    name: "pair-expired",
    path: "/pair",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": error(404, "pairing_not_found"),
    }),
  },
  {
    name: "pair-too-many",
    path: "/pair",
    api: apiFor(null, { "POST /api/pairing": error(429, "too_many_pairings") }),
  },
  {
    name: "pair-offline",
    path: "/pair",
    api: apiFor(null, { "POST /api/pairing": pairingStarted, "POST /api/pairing/claim": "abort" }),
  },

  // --- 通話 ---
  {
    name: "dialog-start-call",
    path: "/",
    api: apiFor(member),
    act: async (page) => {
      await open("放送・まとめて呼ぶ")(page);
      await page.getByRole("checkbox", { name: "リビング" }).check();
    },
  },
  {
    name: "home-call-refused",
    path: "/",
    api: apiFor(member, { "POST /api/calls": error(409, "nobody_reachable") }),
    act: async (page) => {
      await open("「キッチン」を呼び出す")(page);
      await page.getByRole("alert").waitFor();
    },
  },
  {
    name: "call-incoming",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/current": { body: { call: kitchenCallsLiving } } }),
    deviceToken: true,
    online: ONLINE_MORE,
    push: [callMessage(kitchenCallsLiving)],
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    name: "call-incoming-from-user",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/current": { body: { call: memberCallsTwo } } }),
    deviceToken: true,
    push: [callMessage(memberCallsTwo)],
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    name: "call-incoming-large",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/current": { body: { call: kitchenCallsLiving } } }),
    deviceToken: true,
    online: ONLINE_MORE,
    push: [callMessage(kitchenCallsLiving)],
    textSize: "large",
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    name: "call-joining",
    path: "/",
    // 「出る」の返事が来ないままにして、つないでいる途中を撮る
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: "hang",
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByText("と、つないでいます").waitFor();
    },
  },
  {
    name: "call-outgoing",
    path: "/",
    api: apiFor(member, { "POST /api/calls": joined(memberCallsLiving, {}, true, 201) }),
    act: async (page) => {
      await open("「リビング」を呼び出す")(page);
      await page.getByRole("button", { name: "やめる" }).waitFor();
    },
  },
  {
    name: "call-outgoing-group",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({
          caller: { who: "member" },
          callees: [{ who: "living" }, { who: "kitchen", state: "declined" }, { who: "kids" }],
        }),
        {},
        true,
        201,
      ),
    }),
    online: ONLINE_MORE,
    act: async (page) => {
      await open("放送・まとめて呼ぶ")(page);
      await page.getByRole("radio", { name: /^通話する/ }).check();
      await page.getByRole("checkbox", { name: /^家じゅう/ }).check();
      await page.getByRole("button", { name: "呼び出す", exact: true }).click();
      await page.getByRole("dialog", { name: /呼び出しています/ }).waitFor();
    },
  },
  {
    name: "call-talking",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({ caller: { who: "member" }, callees: [{ who: "living", state: "joined" }] }),
        { remotes: [{ id: PARTY.living, speaking: true }] },
        true,
        201,
      ),
    }),
    act: async (page) => {
      await open("「リビング」を呼び出す")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-talking-tablet",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, {
        remotes: [{ id: PARTY.kitchen, speaking: true }],
      }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-talking-tablet-large",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, { remotes: [{ id: PARTY.kitchen }], speaking: true }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    textSize: "large",
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-talking-group",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({
          caller: { who: "member" },
          callees: [
            { who: "living", state: "joined" },
            { who: "kitchen", state: "joined" },
            { who: "kids" },
          ],
        }),
        {
          remotes: [
            { id: PARTY.living, speaking: true },
            { id: PARTY.kitchen, camera: false, mic: false },
          ],
        },
        true,
        201,
      ),
    }),
    online: ONLINE_MORE,
    act: async (page) => {
      await open("「リビング」を呼び出す")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
      await page.getByRole("button", { name: "マイクを切る" }).click();
    },
  },
  {
    name: "call-auto-answered",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLivingAuto } },
      [ANSWER]: joined(kitchenTalksToLiving, { remotes: [{ id: PARTY.kitchen }] }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLivingAuto)],
    act: (page) => page.getByRole("button", { name: "切る", exact: true }).waitFor(),
  },
  {
    name: "call-trouble",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, {
        remotes: [{ id: PARTY.kitchen }],
        link: "reconnecting",
        audioBlocked: true,
        camera: "unavailable",
      }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "音を出す" }).waitFor();
    },
  },
  {
    name: "call-broadcasting",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({
          kind: "broadcast",
          caller: { who: "member" },
          callees: [
            { who: "living", state: "joined", autoJoin: true },
            { who: "kitchen", autoJoin: true },
          ],
        }),
        {},
        true,
        201,
      ),
    }),
    act: async (page) => {
      await open("放送・まとめて呼ぶ")(page);
      await page.getByRole("checkbox", { name: /^家じゅう/ }).check();
      await open("放送を始める")(page);
      await page.getByRole("button", { name: "放送を終える" }).waitFor();
    },
  },
  {
    name: "call-listening",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenStartsBroadcast } },
      [ANSWER]: joined(
        kitchenBroadcasts,
        { remotes: [{ id: PARTY.kitchen, speaking: true }] },
        false,
      ),
    }),
    deviceToken: true,
    push: [callMessage(kitchenStartsBroadcast)],
    act: (page) => page.getByRole("button", { name: "聞くのをやめる" }).waitFor(),
  },
  {
    name: "call-ended",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    push: [
      callMessage(kitchenCallsLiving),
      callMessage(
        callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }], ended: "cancelled" }),
      ),
    ],
    act: (page) => page.getByRole("button", { name: "閉じる" }).waitFor(),
  },
  {
    name: "call-ended-failed",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    push: [
      callMessage(kitchenCallsLiving),
      callMessage(
        callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }], ended: "failed" }),
      ),
    ],
    act: (page) => page.getByRole("button", { name: "閉じる" }).waitFor(),
  },
];

// --- 撮る ---

async function answer(route: Route, api: Api) {
  const request = route.request();
  const key = `${request.method()} ${new URL(request.url()).pathname}`;
  const found = api[key];
  const reply = typeof found === "function" ? found(request.headers()) : found;
  if (reply === "abort") return route.abort("connectionrefused");
  if (reply === "hang") return;
  if (reply === undefined) {
    return route.fulfill({ status: 404, json: { error: { code: "not_found", message: key } } });
  }
  if (reply.body === undefined) return route.fulfill({ status: reply.status ?? 204 });
  return route.fulfill({ status: reply.status ?? 200, json: reply.body });
}

async function shoot(context: BrowserContext, scene: Scene, file: string) {
  const page = await context.newPage();
  await page.route("**/api/**", (route) => answer(route, scene.api));
  await page.routeWebSocket("**/api/realtime/ws**", (ws) => {
    const online = scene.online ?? ONLINE;
    if (online === "down") return ws.close();
    ws.onMessage((message) => {
      if (message === '{"type":"ping"}') ws.send('{"type":"pong"}');
    });
    ws.send(JSON.stringify({ type: "hello", onlineDeviceIds: online }));
    for (const message of scene.push ?? []) ws.send(JSON.stringify(message));
  });
  // 文字サイズは、ブラウザが覚えている（src/ui/TextSize.tsx と同じ鍵）。前の画面の選び方を持ち越さない
  await page.addInitScript((size) => {
    if (size) localStorage.setItem("comu.textSize", size);
    else localStorage.removeItem("comu.textSize");
  }, scene.textSize);
  if (scene.deviceToken) {
    await page.addInitScript(() => localStorage.setItem("comu.deviceToken", "preview-token"));
  }
  await page.goto(ORIGIN + scene.path);
  await page.waitForLoadState("networkidle");
  await scene.act?.(page);
  for (let i = 0; i < FRAMES; i++) {
    await page.screenshot({ path: file.replace(/\.png$/, `.f${i}.png`) });
    await page.waitForTimeout(110);
  }
  // 出てくる時の動きが終わるのを待つ
  await page.waitForTimeout(600);
  // 通話の映像（作りもの）は、最初の 1 枚が出るまで少しかかる
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll("video")].every(
          (video) => video.videoWidth > 0 && video.currentTime > 0,
        ),
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  await page.screenshot({ path: file });
  await page.close();
}

const filters = process.argv.slice(2);
const scenes = SCENES.filter(
  (scene) => filters.length === 0 || filters.some((f) => scene.name.includes(f)),
);

await mkdir(SHOTS, { recursive: true });
const server = await createServer({
  root: WEB,
  logLevel: "warn",
  // 開発の入口（Caddy・8443）を通さないので、HMR の接続先もこのポートにする
  server: { host: "127.0.0.1", port: PORT, strictPort: true, ws: { clientPort: PORT } },
});
await server.listen();
const browser = await chromium.launch();
try {
  // 大きさ × 明暗 の組ごとに、並べて撮る
  const variants = Object.entries(VIEWPORTS).flatMap(([size, viewport]) =>
    SCHEMES.map((colorScheme) => ({ size, viewport, colorScheme })),
  );
  await Promise.all(
    variants.map(async ({ size, viewport, colorScheme }) => {
      const context = await browser.newContext({
        viewport,
        colorScheme,
        locale: "ja-JP",
        deviceScaleFactor: size === "phone" ? 2 : 1,
        hasTouch: size !== "desktop",
      });
      for (const scene of scenes) {
        const file = join(SHOTS, `${scene.name}.${size}.${colorScheme}.png`);
        try {
          await shoot(context, scene, file);
        } catch (cause) {
          console.error(`撮れなかった: ${scene.name} (${size}, ${colorScheme})`, cause);
          process.exitCode = 1;
        }
      }
      await context.close();
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
console.log(
  `${scenes.length} 画面 × ${Object.keys(VIEWPORTS).length} × ${SCHEMES.length} → ${SHOTS}`,
);
