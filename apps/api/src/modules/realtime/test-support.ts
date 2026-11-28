// realtime の試験で使う道具（試験からだけ import する）。
// 本物のサーバー（Bun.serve）を立て、本物の WebSocket でつなぐ。
import { expect } from "bun:test";
import {
  type Principal,
  type RealtimeServerMessage,
  realtimeServerMessageSchema,
  realtimeTicketResponseSchema,
} from "@comu/shared";
import { RedisClient } from "bun";
import type { Hono } from "hono";
import { websocket } from "hono/bun";
import { appAs } from "../../../test/helpers";
import { type DomainEvents, events } from "../../platform/events";
import type { AppEnv } from "../../platform/principal";
import { redis } from "../../platform/redis";
import { type Bus, createHub, type Hub, type HubOptions } from "./hub";
import { createRealtimeRoutes } from "./routes";

/** 待つ長さの上限（ms）。届くはずの物は、ふつう数 ms で届く。 */
const WAIT_MS = 2000;

const cleanups: (() => Promise<void> | void)[] = [];

/** 試験が立てたサーバー・ハブ・WebSocket を片付ける。各試験の後に呼ぶ。 */
export async function cleanup(): Promise<void> {
  for (const run of cleanups.splice(0).reverse()) await run();
}

export function onCleanup(run: () => Promise<void> | void): void {
  cleanups.push(run);
}

/** `check` が true を返すまで待つ。 */
export async function until(check: () => boolean | Promise<boolean>, what: string): Promise<void> {
  const deadline = Date.now() + WAIT_MS;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`待っても、ならない: ${what}`);
    await Bun.sleep(5);
  }
}

/** platform/events とは別の、知らせの道。api のプロセスが分かれているのと同じにする。 */
export function createBus(): Bus {
  const listeners = new Map<string, Set<(payload: never) => unknown>>();
  return {
    on(name, listener) {
      const set = listeners.get(name) ?? new Set();
      listeners.set(name, set);
      set.add(listener);
      return () => void set.delete(listener);
    },
    async emit(name, payload) {
      for (const listener of listeners.get(name) ?? []) {
        await (listener as (payload: unknown) => unknown)(payload);
      }
    },
  };
}

/** `bus` に知らされた `device.offline` を、知らされた順にためる。 */
export function offlineEvents(bus: Bus = events): DomainEvents["device.offline"][] {
  const seen: DomainEvents["device.offline"][] = [];
  onCleanup(bus.on("device.offline", (payload) => void seen.push(payload)));
  return seen;
}

export type Client = {
  socket: WebSocket;
  /** 届いて、まだ `next` で受け取っていない物。 */
  inbox: RealtimeServerMessage[];
  /**
   * 次に届く物。待っても届かなければ失敗。
   * 端末（タブレット）の在席を見る試験が多いので、人（利用者）の在席は、ここでは見せない:
   * `userPresence` は飛ばし、`hello` からは `onlineUserIds` を外す。人の在席を見る試験は `nextRaw` を使う。
   */
  next(): Promise<RealtimeServerMessage>;
  /** 次に届く物を、届いたまま。 */
  nextRaw(): Promise<RealtimeServerMessage>;
  /** `pong` を飛ばして、次に届く物。 */
  nextEvent(): Promise<RealtimeServerMessage>;
  /** 閉じた時のコード。 */
  closed: Promise<number>;
  /** つながるのを待って送る。 */
  send(data: string | Uint8Array<ArrayBuffer>): Promise<void>;
};

/** WebSocket でつなぐ。届いた物は、約束（`realtimeServerMessageSchema`）に合うことも確かめる。 */
export function openSocket(url: string): Client {
  const socket = new WebSocket(url);
  const inbox: RealtimeServerMessage[] = [];
  let broken: Error | null = null;
  let wake: (() => void) | null = null;
  const opened = new Promise<void>((resolve) => socket.addEventListener("open", () => resolve()));
  socket.addEventListener("message", (event) => {
    try {
      inbox.push(realtimeServerMessageSchema.parse(JSON.parse(String(event.data))));
    } catch (error) {
      broken = new Error(`約束に合わない物が届いた: ${String(event.data)}`, { cause: error });
    }
    wake?.();
  });
  const closed = new Promise<number>((resolve) => {
    socket.addEventListener("close", (event) => resolve(event.code));
  });
  onCleanup(async () => {
    socket.close();
    await closed;
  });

  async function next(): Promise<RealtimeServerMessage> {
    for (;;) {
      const message = await nextRaw();
      if (message.type === "userPresence") continue;
      if (message.type !== "hello") return message;
      const { onlineUserIds: _users, ...hello } = message;
      return hello;
    }
  }

  async function nextRaw(): Promise<RealtimeServerMessage> {
    const deadline = Date.now() + WAIT_MS;
    while (inbox.length === 0) {
      if (broken) throw broken;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error("WebSocket に何も届かない");
      await Promise.race([new Promise<void>((resolve) => (wake = resolve)), Bun.sleep(left)]);
    }
    if (broken) throw broken;
    return inbox.shift() as RealtimeServerMessage;
  }

  return {
    socket,
    inbox,
    closed,
    next,
    nextRaw,
    async nextEvent() {
      for (;;) {
        const message = await next();
        if (message.type !== "pong") return message;
      }
    },
    async send(data) {
      await opened;
      socket.send(data);
    },
  };
}

export type Instance = {
  hub: Hub;
  /** `ws://…/ws`（切符は付いていない）。 */
  wsUrl: string;
  ticket(principal: Principal): Promise<string>;
  /** もらってある切符でつなぐ。 */
  open(ticket: string): Client;
  /** 切符をもらってつなぐ。 */
  connect(principal: Principal): Promise<Client>;
  /** 切符をもらってつなぎ、`hello` まで受け取る。 */
  join(principal: Principal): Promise<Client>;
};

/** ルートを本物のサーバーに載せる。WebSocket の入口は、送り主なしで呼ぶ（切符だけで決まる）。 */
export function serve(routes: Hono<AppEnv, never, string>): Omit<Instance, "hub"> {
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: appAs(null, routes).fetch,
    websocket,
  });
  onCleanup(() => server.stop(true));
  const wsUrl = `ws://127.0.0.1:${server.port}/ws`;

  async function ticket(principal: Principal): Promise<string> {
    const res = await appAs(principal, routes).request("/ticket", { method: "POST" });
    expect(res.status).toBe(200);
    return realtimeTicketResponseSchema.parse(await res.json()).ticket;
  }

  function open(ticket: string): Client {
    return openSocket(`${wsUrl}?ticket=${ticket}`);
  }

  async function connect(principal: Principal): Promise<Client> {
    return open(await ticket(principal));
  }

  async function join(principal: Principal): Promise<Client> {
    const client = await connect(principal);
    expect((await client.next()).type).toBe("hello");
    return client;
  }

  return { wsUrl, ticket, open, connect, join };
}

/** api をもう 1 台、同じプロセスの中に立てる（ハブ・ルート・サーバー）。 */
export async function startInstance(options: HubOptions = {}): Promise<Instance> {
  const hub = createHub(options);
  await hub.start();
  onCleanup(() => hub.stop());
  return { hub, ...serve(createRealtimeRoutes(hub)) };
}

/** 試験用の Redis の、全部の鍵と中身。 */
export async function dumpRedis(): Promise<Record<string, unknown>> {
  const dump: Record<string, unknown> = {};
  for (const key of await redis.keys("*")) {
    const type: string = await redis.send("TYPE", [key]);
    if (type === "string") dump[key] = await redis.get(key);
    else if (type === "hash") dump[key] = await redis.hgetall(key);
    else if (type === "zset") dump[key] = await redis.send("ZRANGE", [key, "0", "-1"]);
    else throw new Error(`中身の読み方を知らない型: ${key} (${type})`);
  }
  return dump;
}

/** 在席の鍵（`realtime:presence:*`）だけの中身。 */
export async function dumpPresence(): Promise<Record<string, unknown>> {
  const dump = await dumpRedis();
  return Object.fromEntries(
    Object.entries(dump).filter(([key]) => key.startsWith("realtime:presence:")),
  );
}

/** Redis につながっている接続のうち、名前が `name` のものを切る（Redis の側から）。切った数を返す。 */
export async function killRedisClient(name: string): Promise<number> {
  const list: string = await redis.send("CLIENT", ["LIST"]);
  const ids = list
    .split("\n")
    .filter((line) => line.includes(` name=${name} `))
    .map((line) => /(?:^| )id=(\d+)/.exec(line)?.[1] ?? "");
  for (const id of ids) await redis.send("CLIENT", ["KILL", "ID", id]);
  return ids.length;
}

/** 生の Redis の接続（pub/sub を外から聞く・流すため）。 */
export function rawRedis(url: string): RedisClient {
  const client = new RedisClient(url);
  onCleanup(() => client.close());
  return client;
}
