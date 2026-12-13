// 試験で使う道具。本物の DB・Redis（試験用）を相手にする。
import type { DevicePrincipal, Principal, UserPrincipal } from "@comu/shared";
import { Hono } from "hono";
import { db } from "../src/platform/db";
import { type DomainEvents, events } from "../src/platform/events";
import type { AppEnv } from "../src/platform/principal";
import { redis } from "../src/platform/redis";

/** 送り主を決め打ちにして、モジュールのルートだけを載せた app。app.ts を通さずにモジュールを試す。 */
export function appAs<Routes extends Hono<AppEnv, never, string>>(
  principal: Principal | null,
  routes: Routes,
) {
  return new Hono<AppEnv>()
    .use(async (c, next) => {
      c.set("principal", principal);
      await next();
    })
    .route("/", routes);
}

export const adminUser: UserPrincipal = {
  kind: "user",
  userId: "01900000-0000-7000-8000-000000000001",
  name: "管理者",
  email: "admin@comu.test",
  isAdmin: true,
};

export const memberUser: UserPrincipal = {
  kind: "user",
  userId: "01900000-0000-7000-8000-000000000002",
  name: "家族",
  email: "member@comu.test",
  isAdmin: false,
};

/** 端末の送り主。DB に行は作らない（要る時は、試験の中で作ってから id を渡す）。 */
export function devicePrincipal(overrides: Partial<DevicePrincipal> = {}): DevicePrincipal {
  return {
    kind: "device",
    deviceId: "01900000-0000-7000-8000-0000000000d1",
    name: "リビングのタブレット",
    roomId: "01900000-0000-7000-8000-0000000000a1",
    ...overrides,
  };
}

/** 全部のテーブルを空にする。各試験の前に呼ぶ。 */
export async function resetDb(): Promise<void> {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const names = tables.map((t) => `"${t.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE ${names} CASCADE`);
}

/** 試験用の Redis（今の番号だけ）を空にする。各試験の前に呼ぶ。 */
export async function resetRedis(): Promise<void> {
  await redis.send("FLUSHDB", []);
}

/**
 * `fn` の間に `platform/events` へ知らされたものを、知らされた順に返す。
 * 聞く側のモジュールを載せずに、「知らせたこと」だけを確かめる。
 */
export async function eventsDuring(
  fn: () => unknown,
): Promise<{ name: string; payload: unknown }[]> {
  const seen: { name: string; payload: unknown }[] = [];
  const names: (keyof DomainEvents)[] = [
    "rooms.changed",
    "devices.changed",
    "sounds.changed",
    "users.changed",
    "calls.changed",
    "home.changed",
    "cameras.changed",
    "switches.changed",
    "car.changed",
    "home.alert",
    "device.deleted",
    "device.offline",
  ];
  const offs = names.map((name) => events.on(name, (payload) => void seen.push({ name, payload })));
  try {
    await fn();
  } finally {
    for (const off of offs) off();
  }
  return seen;
}
