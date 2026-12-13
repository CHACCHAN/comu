import type { HealthResponse, MeResponse } from "@comu/shared";
import { TABLET_APP_ORIGIN } from "@comu/shared";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { authRoutes, listUsers, resolveSessionPrincipal, userRoutes } from "./modules/auth";
import { createCalls } from "./modules/calls";
import { createCameras } from "./modules/cameras";
import { createCar } from "./modules/car";
import {
  deviceRoutes,
  listDevices,
  pairingRoutes,
  recordDeviceSeen,
  resolveDevicePrincipal,
} from "./modules/devices";
import { createHome } from "./modules/home";
import { createHomeAssistant } from "./modules/homeassistant";
import { createLlm } from "./modules/llm";
import {
  listOnlineDeviceIds,
  listOnlineUserIds,
  realtimeRoutes,
  sendRealtime,
  startRealtime,
  stopRealtime,
} from "./modules/realtime";
import { listRooms, roomRoutes } from "./modules/rooms";
import { createSoundEffects, soundRoutes } from "./modules/sounds";
import { createSwitches } from "./modules/switches";
import { createVision } from "./modules/vision";
import { isDbReachable } from "./platform/db";
import { env } from "./platform/env";
import { events } from "./platform/events";
import { jsonError } from "./platform/http";
import type { AppEnv } from "./platform/principal";
import { isRedisReachable } from "./platform/redis";
import { serveWebDist } from "./platform/web-dist";

/**
 * 送り主を決める。端末トークンのヘッダ（Authorization）が付いていれば端末として確かめ、
 * 無ければセッションの Cookie を見る。ヘッダが付いているのに通らなかった時、Cookie には戻らない。
 */
const principal = createMiddleware<AppEnv>(async (c, next) => {
  const hasToken = c.req.header("authorization") !== undefined;
  c.set("principal", hasToken ? await resolveDevicePrincipal(c) : await resolveSessionPrincipal(c));
  await next();
});

// モジュールをまたぐ知らせ: 端末の接続が切れた（realtime）→ 最後につながった時を残す（devices）
events.on("device.offline", ({ deviceId, at }) => recordDeviceSeen(deviceId, at));

// 通話（calls）が頼むこと: 端末と部屋は devices・rooms から、人は auth から、在席と合図は realtime から
const calls = createCalls({
  async listDevices() {
    const [devices, rooms] = await Promise.all([listDevices(), listRooms()]);
    const roomNames = new Map(rooms.map((room) => [room.id, room.name]));
    return devices.map((device) => ({
      id: device.id,
      name: device.name,
      roomId: device.roomId,
      roomName: roomNames.get(device.roomId) ?? "",
      autoAnswer: device.autoAnswer,
    }));
  },
  onlineDeviceIds: listOnlineDeviceIds,
  listUsers,
  onlineUserIds: listOnlineUserIds,
  notify: sendRealtime,
});

// サウンドパネル（sounds）が頼むこと: 部屋の端末は devices・rooms から、在席と合図は realtime から
const soundEffects = createSoundEffects({
  async roomDeviceIds(roomId) {
    const [devices, rooms] = await Promise.all([listDevices(), listRooms()]);
    if (!rooms.some((room) => room.id === roomId)) return null;
    return devices.filter((device) => device.roomId === roomId).map((device) => device.id);
  },
  async deviceExists(deviceId) {
    return (await listDevices()).some((device) => device.id === deviceId);
  },
  onlineDeviceIds: listOnlineDeviceIds,
  notify: sendRealtime,
});

// Home Assistant とのつながり（必ず要る。天気・ニュース・カメラ・照明とスイッチの窓口。届かない間は、つなぎ直し続ける）
const homeAssistant = createHomeAssistant({
  url: env.HOME_ASSISTANT_URL,
  token: env.HOME_ASSISTANT_TOKEN,
});

// 部屋に置いたカメラ（HA のカメラ）と、映像のつなぎの取り次ぎ。HA とは、homeassistant を通して話す
const cameras = createCameras({ homeAssistant });

// 部屋に置いた照明とスイッチ（HA の light.*・switch.*）と、点ける・消すの取り次ぎ。
// 知らせは、照明とスイッチだけの物（onSwitchesChange）を渡す（点ける・消すたびに、カメラやホームを取り直させない）
const switches = createSwitches({
  homeAssistant: {
    get status() {
      return homeAssistant.status;
    },
    switches: () => homeAssistant.switches(),
    onChange: (listener) => homeAssistant.onSwitchesChange(listener),
    turn: (entityId, on) => homeAssistant.turn(entityId, on),
  },
});

// 絵の特徴を取るモデル（ONNX。ファイルが無ければ、使わない）。いまは、車が家にあるかを決めるのに使う
const vision = createVision({ modelPath: env.VISION_MODEL_PATH });

// 車が家にあるか（car）が頼むこと: 絵の特徴は vision から、カメラの一覧は cameras から、カメラの 1 枚は homeassistant から
const car = createCar({
  vision,
  cameras: { list: () => cameras.list() },
  homeAssistant: { cameraSnapshot: (entityId) => homeAssistant.cameraSnapshot(entityId) },
  checkSeconds: env.CAR_CHECK_SECONDS,
});

// ホームの画面（配置・天気・ニュース・写真）と、地震の知らせ。知らせは、platform/events を通って realtime が画面へ送る
const home = createHome({ quakeUrl: env.QUAKE_WS_URL, homeAssistant });

// 言葉のモデル（LLM）。窓口は LiteLLM（URL とモデルの名前が無ければ、使わない）。いまは、部屋の絵の候補を作るだけ
const llm = createLlm({
  baseUrl: env.LLM_BASE_URL,
  model: env.LLM_MODEL,
  apiKey: env.LLM_API_KEY,
  effort: env.LLM_EFFORT,
});

/**
 * 裏で動く仕事（合図・在席・通話の期限・地震の知らせ・車の見張り）を始める。サーバーを立てる時に 1 度呼ぶ。
 * HA とのつながりと、カメラ・照明とスイッチの見張りは、作った時に始まっている。ここで始めるのは、stopApp の後に、
 * また始める時だけ（試験）。つなぎ直した知らせが、画面とつながった後に届かないように、合図（realtime）より先に待つ。
 */
export async function startApp(): Promise<void> {
  await homeAssistant.start();
  cameras.start();
  switches.start();
  await startRealtime();
  await calls.start();
  await home.start();
  car.start();
}

/** 裏で動く仕事を止める。つながっている端末は、在席から外れる。 */
export async function stopApp(): Promise<void> {
  await car.stop();
  cameras.stop();
  switches.stop();
  homeAssistant.stop();
  await home.stop();
  await calls.stop();
  await stopRealtime();
}

const api = new Hono<AppEnv>()
  // health は送り主を見ない（Redis が止まっていても、止まっていると答えられるように）。
  // タブレットのアプリの中の「つながりません」のページ（別の origin）が、サーバーが戻ったかを確かめるのに使うので、
  // ここだけ、その origin から読むのを許す（ほかの api は、同じ origin からしか呼べない）
  .get("/health", cors({ origin: TABLET_APP_ORIGIN, allowMethods: ["GET"] }), async (c) => {
    const [db, redis] = await Promise.all([isDbReachable(), isRedisReachable()]);
    const ok = db && redis;
    const body: HealthResponse = { status: ok ? "ok" : "degraded", checks: { db, redis } };
    return c.json(body, ok ? 200 : 503);
  })
  // 別のサイトに置いたフォームから、Cookie 付きで送られるのを断る
  .use(csrf({ origin: env.PUBLIC_ORIGIN }))
  .use(principal)
  .get("/me", (c) => c.json({ principal: c.get("principal") } satisfies MeResponse))
  .route("/auth", authRoutes)
  .route("/users", userRoutes)
  .route("/rooms", roomRoutes)
  // 効果音（/sounds/effects）は、家の音の所（/sounds/:slot）より先に置く
  .route("/sounds/effects", soundEffects)
  .route("/sounds", soundRoutes)
  .route("/home", home.routes)
  .route("/devices", deviceRoutes)
  .route("/cameras", cameras.routes)
  .route("/switches", switches.routes)
  .route("/car", car.routes)
  .route("/llm", llm.routes)
  .route("/pairing", pairingRoutes)
  .route("/realtime", realtimeRoutes)
  .route("/calls", calls.routes);

const HTTP_ERROR_CODES: Record<number, string> = {
  400: "invalid_request",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
};

export const app = new Hono()
  .route("/api", api)
  .notFound((c) => jsonError(c, 404, "not_found", "その api は無い"))
  // 失敗の返事の形をそろえる（壊れた JSON、CSRF、思わぬ失敗）
  .onError((error, c) => {
    if (error instanceof HTTPException) {
      const code = HTTP_ERROR_CODES[error.status] ?? "http_error";
      return jsonError(c, error.status, code, error.message);
    }
    console.error(error);
    return jsonError(c, 500, "internal_error", "サーバーの中で失敗した");
  });

// 本番のイメージでは、api がビルド済みの画面も配る（イメージは 1 つ）。api の道でないものだけが、ここへ来る
if (env.WEB_DIST !== undefined) {
  app.use(serveWebDist(env.WEB_DIST));
}

/** web が Hono の RPC クライアントに渡す型。 */
export type AppType = typeof app;
