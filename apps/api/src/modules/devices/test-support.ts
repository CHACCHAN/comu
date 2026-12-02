// devices の試験で使う道具（試験からだけ import する）。
import { expect } from "bun:test";
import {
  approvePairingResponseSchema,
  claimPairingResponseSchema,
  errorResponseSchema,
  type Principal,
  startPairingResponseSchema,
} from "@comu/shared";
import { Hono } from "hono";
import { adminUser, appAs } from "../../../test/helpers";
import { db } from "../../platform/db";
import type { AppEnv } from "../../platform/principal";
import { redis } from "../../platform/redis";
import { deviceRoutes, pairingRoutes, resolveDevicePrincipal } from "./index";

export const UNKNOWN_ID = "01900000-0000-7000-8000-0000000000ff";

/** `resolveDevicePrincipal` が返したものを、そのまま見るための入口。 */
const whoamiRoutes = new Hono<AppEnv>().get("/whoami", async (c) =>
  c.json({ principal: await resolveDevicePrincipal(c) }),
);

function request(method: string, body?: unknown): RequestInit {
  return {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  };
}

export function pairing(principal: Principal | null, path: string, body?: unknown) {
  return appAs(principal, pairingRoutes).request(path, request("POST", body));
}

export function devices(principal: Principal | null, method: string, path: string, body?: unknown) {
  return appAs(principal, deviceRoutes).request(path, request(method, body));
}

/** `Authorization` ヘッダと、ブラウザの名乗り（どちらも、無ければ付けない）で呼んだ時の送り主。 */
export async function whoami(authorization?: string, userAgent?: string): Promise<unknown> {
  const res = await appAs(null, whoamiRoutes).request("/whoami", {
    headers: {
      ...(authorization === undefined ? {} : { Authorization: authorization }),
      ...(userAgent === undefined ? {} : { "User-Agent": userAgent }),
    },
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { principal: unknown }).principal;
}

export async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

export async function createRoom(name = "リビング") {
  return await db.room.create({ data: { name } });
}

export async function start() {
  const res = await pairing(null, "/");
  expect(res.status).toBe(201);
  return startPairingResponseSchema.parse(await res.json());
}

export async function approve(code: string, roomId: string, name = "リビングのタブレット") {
  const res = await pairing(adminUser, "/approve", { code, name, roomId });
  expect(res.status).toBe(201);
  return approvePairingResponseSchema.parse(await res.json()).device;
}

export async function claim(pairingSecret: string) {
  const res = await pairing(null, "/claim", { pairingSecret });
  expect(res.status).toBe(200);
  return claimPairingResponseSchema.parse(await res.json());
}

/** ペアリングを最後まで通して、端末とそのトークンを得る。 */
export async function pairDevice(roomId: string, name = "リビングのタブレット") {
  const started = await start();
  await approve(started.code, roomId, name);
  const claimed = await claim(started.pairingSecret);
  if (claimed.status !== "approved") throw new Error("承認したのに受け取れない");
  return { ...started, device: claimed.device, deviceToken: claimed.deviceToken };
}

/** 期限の付いた鍵を、今すぐ期限切れにする（PAIRING_TTL_SECONDS が過ぎたのと同じ）。 */
export async function expireKeys(keys?: string[]): Promise<void> {
  for (const key of keys ?? (await redis.keys("*"))) {
    if ((await redis.ttl(key)) >= 0) await redis.pexpire(key, 1);
  }
  await Bun.sleep(20);
}

/** 試験用の Redis の、全部の鍵と中身。 */
export async function dumpRedis(): Promise<Record<string, unknown>> {
  const dump: Record<string, unknown> = {};
  for (const key of await redis.keys("*")) {
    const type: string = await redis.send("TYPE", [key]);
    if (type === "string") dump[key] = await redis.get(key);
    else if (type === "hash") dump[key] = await redis.hgetall(key);
    else if (type === "set") dump[key] = await redis.send("SMEMBERS", [key]);
    else throw new Error(`中身の読み方を知らない型: ${key} (${type})`);
  }
  return dump;
}
