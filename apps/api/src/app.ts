import type { HealthResponse, MeResponse } from "@comu/shared";
import { TABLET_APP_ORIGIN } from "@comu/shared";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { authRoutes, resolveSessionPrincipal } from "./modules/auth";
import { createCalls } from "./modules/calls";
import {
  deviceRoutes,
  listDevices,
  pairingRoutes,
  recordDeviceSeen,
  resolveDevicePrincipal,
} from "./modules/devices";
import {
  listOnlineDeviceIds,
  realtimeRoutes,
  sendRealtime,
  startRealtime,
  stopRealtime,
} from "./modules/realtime";
import { listRooms, roomRoutes } from "./modules/rooms";
import { soundRoutes } from "./modules/sounds";
import { isDbReachable } from "./platform/db";
import { env } from "./platform/env";
import { events } from "./platform/events";
import { jsonError } from "./platform/http";
import type { AppEnv } from "./platform/principal";
import { isRedisReachable } from "./platform/redis";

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

// 通話（calls）が頼むこと: 端末と部屋は devices・rooms から、在席と合図は realtime から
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
  notify: sendRealtime,
});

/** 裏で動く仕事（合図・在席・通話の期限）を始める。サーバーを立てる時に 1 度呼ぶ。 */
export async function startApp(): Promise<void> {
  await startRealtime();
  await calls.start();
}

/** 裏で動く仕事を止める。つながっている端末は、在席から外れる。 */
export async function stopApp(): Promise<void> {
  await calls.stop();
  await stopRealtime();
}

const api = new Hono<AppEnv>()
  // タブレットのアプリ（APK）の画面は、api とは別の origin から呼ぶ。Cookie は通さない（端末トークンのヘッダだけ）
  .use(
    cors({
      origin: TABLET_APP_ORIGIN,
      allowHeaders: ["Authorization", "Content-Type"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      maxAge: 600,
    }),
  )
  // health は送り主を見ない（Redis が止まっていても、止まっていると答えられるように）
  .get("/health", async (c) => {
    const [db, redis] = await Promise.all([isDbReachable(), isRedisReachable()]);
    const ok = db && redis;
    const body: HealthResponse = { status: ok ? "ok" : "degraded", checks: { db, redis } };
    return c.json(body, ok ? 200 : 503);
  })
  // 別のサイトに置いたフォームから、Cookie 付きで送られるのを断る。
  // タブレットのアプリの origin は、Cookie が付いていない時だけ通す（ログインのセッションは、そこからは使わせない）
  .use(
    csrf({
      origin: (origin, c) =>
        origin === env.PUBLIC_ORIGIN ||
        (origin === TABLET_APP_ORIGIN && c.req.header("cookie") === undefined),
    }),
  )
  .use(principal)
  .get("/me", (c) => c.json({ principal: c.get("principal") } satisfies MeResponse))
  .route("/auth", authRoutes)
  .route("/rooms", roomRoutes)
  .route("/sounds", soundRoutes)
  .route("/devices", deviceRoutes)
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

/** web が Hono の RPC クライアントに渡す型。 */
export type AppType = typeof app;
