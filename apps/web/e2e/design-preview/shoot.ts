/**
 * 見た目を確かめるための道具（試験ではない）。
 *
 * Vite を空いているポートで動かし、`/api/*` には作りものの返事を返して、各画面の写真を撮る。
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
const PORT = 5199;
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
  { id: ROOM.kitchen, name: "キッチン", createdAt: iso(40 * 24 * HOUR) },
  { id: ROOM.kids, name: "こども部屋", createdAt: iso(40 * 24 * HOUR) },
  { id: ROOM.study, name: "書斎", createdAt: iso(2 * 24 * HOUR) },
  { id: ROOM.living, name: "リビング", createdAt: iso(40 * 24 * HOUR) },
];
const devices = [
  {
    id: DEVICE.living,
    name: "リビングのタブレット",
    roomId: ROOM.living,
    lastSeenAt: iso(20_000),
    createdAt: iso(40 * 24 * HOUR),
  },
  {
    id: DEVICE.tv,
    name: "テレビの横",
    roomId: ROOM.living,
    lastSeenAt: iso(3 * HOUR + 5 * MIN),
    createdAt: iso(30 * 24 * HOUR),
  },
  {
    id: DEVICE.kitchen,
    name: "キッチンのタブレット",
    roomId: ROOM.kitchen,
    lastSeenAt: iso(26 * HOUR),
    createdAt: iso(30 * 24 * HOUR),
  },
  {
    id: DEVICE.kids,
    name: "こども部屋のタブレット",
    roomId: ROOM.kids,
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

type Reply = { status?: number; body?: unknown };
type Api = Record<string, Reply | "abort">;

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

// --- 撮る画面 ---

type Scene = {
  name: string;
  path: string;
  api: Api;
  /** 端末トークンを持った状態（登録済みのタブレット）で開く。 */
  deviceToken?: boolean;
  /** 写真を撮る前にする操作。 */
  act?: (page: Page) => Promise<void>;
};

const open = (label: string) => (page: Page) => page.getByRole("button", { name: label }).click();

const SCENES: Scene[] = [
  { name: "welcome", path: "/", api: apiFor(null) },
  { name: "welcome-login-failed", path: "/?login=failed", api: apiFor(null) },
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

  { name: "dialog-add-room", path: "/", api: apiFor(admin), act: open("部屋を追加") },
  {
    name: "dialog-add-room-taken",
    path: "/",
    api: apiFor(admin, { "POST /api/rooms": error(409, "room_name_taken") }),
    act: async (page) => {
      await open("部屋を追加")(page);
      await page.getByLabel("部屋の名前").fill("リビング");
      await page.getByRole("button", { name: "追加する" }).click();
    },
  },
  {
    name: "dialog-edit-room-in-use",
    path: "/",
    api: apiFor(admin),
    act: open("部屋「リビング」を変更"),
  },
  { name: "dialog-edit-room", path: "/", api: apiFor(admin), act: open("部屋「書斎」を変更") },
  {
    name: "dialog-delete-room",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await open("部屋「書斎」を変更")(page);
      await open("この部屋を削除する")(page);
    },
  },
  { name: "dialog-add-device", path: "/", api: apiFor(admin), act: open("端末を追加") },
  {
    name: "dialog-add-device-wrong-code",
    path: "/",
    api: apiFor(admin, { "POST /api/pairing/approve": error(404, "pairing_not_found") }),
    act: async (page) => {
      await open("端末を追加")(page);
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
      await open("端末を追加")(page);
      await page.getByRole("button", { name: "登録する" }).click();
    },
  },
  {
    name: "dialog-edit-device",
    path: "/",
    api: apiFor(admin),
    act: open("端末「テレビの横」を変更"),
  },
  {
    name: "dialog-delete-device",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await open("端末「テレビの横」を変更")(page);
      await open("この端末を削除する")(page);
    },
  },
  {
    name: "toast-room-added",
    path: "/",
    api: apiFor(admin, {
      "POST /api/rooms": {
        status: 201,
        body: { room: { id: ROOM.study, name: "書斎", createdAt: iso(0) } },
      },
    }),
    act: async (page) => {
      await open("部屋を追加")(page);
      await page.getByLabel("部屋の名前").fill("書斎");
      await page.getByRole("button", { name: "追加する" }).click();
    },
  },

  { name: "tablet-home", path: "/", api: apiFor(tablet), deviceToken: true },

  {
    name: "pair",
    path: "/pair",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": { body: { status: "pending" } },
    }),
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
];

// --- 撮る ---

async function answer(route: Route, api: Api) {
  const request = route.request();
  const key = `${request.method()} ${new URL(request.url()).pathname}`;
  const reply = api[key];
  if (reply === "abort") return route.abort("connectionrefused");
  if (reply === undefined) {
    return route.fulfill({ status: 404, json: { error: { code: "not_found", message: key } } });
  }
  if (reply.body === undefined) return route.fulfill({ status: reply.status ?? 204 });
  return route.fulfill({ status: reply.status ?? 200, json: reply.body });
}

async function shoot(context: BrowserContext, scene: Scene, file: string) {
  const page = await context.newPage();
  await page.route("**/api/**", (route) => answer(route, scene.api));
  if (scene.deviceToken) {
    await page.addInitScript(() => localStorage.setItem("comu.deviceToken", "preview-token"));
  }
  await page.goto(ORIGIN + scene.path);
  await page.waitForLoadState("networkidle");
  await scene.act?.(page);
  // 出てくる時の動きが終わるのを待つ
  await page.waitForTimeout(600);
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
