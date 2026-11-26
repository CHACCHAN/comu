import type { HealthResponse, MeResponse } from "@comu/shared";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { authRoutes, resolveSessionPrincipal } from "./modules/auth";
import { deviceRoutes, pairingRoutes, resolveDevicePrincipal } from "./modules/devices";
import { roomRoutes } from "./modules/rooms";
import { isDbReachable } from "./platform/db";
import { env } from "./platform/env";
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

const api = new Hono<AppEnv>()
  // health は送り主を見ない（Redis が止まっていても、止まっていると答えられるように）
  .get("/health", async (c) => {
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
  .route("/rooms", roomRoutes)
  .route("/devices", deviceRoutes)
  .route("/pairing", pairingRoutes);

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
