// 全体を通す受け入れ試験（src/*acceptance.test.ts）で使う道具。
// 本物のサーバーを立て、app.ts を通して、ログイン・ペアリング・WebSocket までを人の代わりに行う。
import { afterAll, beforeAll, beforeEach, expect } from "bun:test";
import {
  approvePairingResponseSchema,
  claimPairingResponseSchema,
  type RealtimeServerMessage,
  realtimeServerMessageSchema,
  realtimeTicketResponseSchema,
  roomResponseSchema,
  startPairingResponseSchema,
} from "@comu/shared";
import { app, startApp, stopApp } from "../src/app";
import { websocket } from "../src/modules/realtime";
import { resetDb, resetRedis } from "./helpers";

export const ORIGIN = process.env.PUBLIC_ORIGIN ?? "";

let server: ReturnType<typeof Bun.serve>;
let sockets: WebSocket[] = [];

/**
 * 試験のファイルの先頭で 1 度呼ぶ。本物のサーバー（WebSocket つき）を立て、試験ごとに DB と Redis を空にする。
 * 返る関数は、WebSocket の URL（`/api/realtime/ws` まで）を返す。
 */
export function useServer(): () => string {
  beforeAll(async () => {
    await startApp();
    server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: app.fetch, websocket });
  });
  afterAll(async () => {
    await stopApp();
    await server.stop(true);
  });
  beforeEach(async () => {
    for (const socket of sockets) socket.close();
    sockets = [];
    await resetDb();
    await resetRedis();
  });
  return () => `ws://127.0.0.1:${server.port}/api/realtime/ws`;
}

/** 切符なしで開いた WebSocket も、試験の後で閉じてもらう。 */
export function track(socket: WebSocket): WebSocket {
  sockets.push(socket);
  return socket;
}

function cookieNamed(res: Response, name: string): string {
  const pair = res.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .find((p) => p.startsWith(`${name}=`) && p.length > name.length + 1);
  if (!pair) throw new Error(`${name} の Cookie が無い`);
  return pair;
}

/** 作り物の IdP でログインして、セッションの Cookie を返す。 */
export async function login(user: "admin" | "member"): Promise<string> {
  const start = await app.request("/api/auth/login");
  const idp = new URL(start.headers.get("location") ?? "");
  idp.searchParams.set("user", user);
  const back = await fetch(idp, { redirect: "manual" });
  const callback = new URL(back.headers.get("location") ?? "");
  const done = await app.request(`${callback.pathname}${callback.search}`, {
    headers: { cookie: cookieNamed(start, "comu_login") },
  });
  return cookieNamed(done, "comu_session");
}

export type Headers = Record<string, string>;

export function send(method: string, path: string, headers: Headers, body?: unknown) {
  return app.request(path, {
    method,
    headers: {
      origin: ORIGIN,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export async function createRoom(cookie: string, name: string) {
  const res = await send("POST", "/api/rooms", { cookie }, { name });
  return roomResponseSchema.parse(await res.json()).room;
}

/** ペアリングを最後まで通して、端末と、端末が名乗るヘッダを返す。 */
export async function pairTablet(cookie: string, roomId: string, name: string) {
  const pairing = startPairingResponseSchema.parse(
    await (await send("POST", "/api/pairing", {})).json(),
  );
  const approved = await send(
    "POST",
    "/api/pairing/approve",
    { cookie },
    { code: pairing.code, name, roomId },
  );
  const { device } = approvePairingResponseSchema.parse(await approved.json());
  const claimed = claimPairingResponseSchema.parse(
    await (
      await send("POST", "/api/pairing/claim", {}, { pairingSecret: pairing.pairingSecret })
    ).json(),
  );
  if (claimed.status !== "approved") throw new Error("承認されていない");
  return { device, headers: { authorization: `Bearer ${claimed.deviceToken}` } };
}

/** 切符をもらって WebSocket でつなぐ。届いたものは順に `next()` で受け取る。 */
export async function connect(headers: Headers) {
  const res = await send("POST", "/api/realtime/ticket", headers);
  expect(res.status).toBe(200);
  const { ticket } = realtimeTicketResponseSchema.parse(await res.json());

  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/api/realtime/ws?ticket=${ticket}`);
  sockets.push(socket);
  const inbox: RealtimeServerMessage[] = [];
  let wake: (() => void) | null = null;
  socket.addEventListener("message", (event) => {
    inbox.push(realtimeServerMessageSchema.parse(JSON.parse(String(event.data))));
    wake?.();
  });
  const closed = new Promise<number>((resolve) => {
    socket.addEventListener("close", (event) => resolve(event.code));
  });

  /** 次に届くもの。2 秒待っても届かなければ失敗。 */
  async function next(): Promise<RealtimeServerMessage> {
    const deadline = Date.now() + 2000;
    while (inbox.length === 0) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error("WebSocket に何も届かない");
      await Promise.race([new Promise<void>((resolve) => (wake = resolve)), Bun.sleep(left)]);
    }
    return inbox.shift() as RealtimeServerMessage;
  }

  return { socket, next, closed, inbox };
}
