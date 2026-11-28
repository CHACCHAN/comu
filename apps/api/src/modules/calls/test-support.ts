// calls の試験で使う道具（試験からだけ import する）。
// PostgreSQL と LiveKit は本物。ほかのモジュールに頼むこと（ports）だけを、手で書いた物に差し替える。
import { expect } from "bun:test";
import {
  type Call,
  type CallParticipant,
  type CallParticipantState,
  callResponseSchema,
  currentCallResponseSchema,
  type DevicePrincipal,
  errorResponseSchema,
  type JoinCallResponse,
  joinCallResponseSchema,
  ongoingCallsResponseSchema,
  type Principal,
  type RealtimeServerMessage,
  realtimeServerMessageSchema,
  type StartCallRequest,
} from "@comu/shared";
import { AccessToken, RoomServiceClient, TokenVerifier } from "livekit-server-sdk";
import { adminUser, appAs, devicePrincipal, memberUser } from "../../../test/helpers";
import { db } from "../../platform/db";
import { env } from "../../platform/env";
import type { DomainEvents } from "../../platform/events";
import { type CallOptions, createCalls } from "./calls";
import type { CallPorts, DirectoryDevice, DirectoryUser } from "./ports";

/** 待つ長さの上限（ms）。なるはずの物は、ふつう数十 ms でなる。 */
const WAIT_MS = 3000;

const cleanups: (() => Promise<void> | void)[] = [];

export function onCleanup(run: () => Promise<void> | void): void {
  cleanups.push(run);
}

/** 試験が立てた物（裏の仕事・LiveKit へのつなぎ・LiveKit の部屋）を片付ける。各試験の後に呼ぶ。 */
export async function cleanup(): Promise<void> {
  for (const run of cleanups.splice(0).reverse()) await run();
  // 試験が作った通話の部屋は、終わっていなくても残さない
  const calls = await db.call.findMany({ select: { id: true } });
  for (const { id } of calls) await livekit.deleteRoom(id).catch(() => {});
}

/** `check` が true を返すまで待つ。 */
export async function until(check: () => boolean | Promise<boolean>, what: string): Promise<void> {
  const deadline = Date.now() + WAIT_MS;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`待っても、ならない: ${what}`);
    await Bun.sleep(5);
  }
}

// --- 端末と部屋（作り物。devices・rooms のテーブルには入れない） ---

export const ROOM = {
  living: "01900000-0000-7000-8000-0000000000a1",
  bedroom: "01900000-0000-7000-8000-0000000000a2",
  kitchen: "01900000-0000-7000-8000-0000000000a3",
} as const;

export const UNKNOWN_ID = "01900000-0000-7000-8000-0000000000ff";

function device(n: number, name: string, roomId: string, roomName: string): DirectoryDevice {
  const id = `01900000-0000-7000-8000-0000000000d${n}`;
  return { id, name, roomId, roomName, autoAnswer: false };
}

export const living = device(1, "リビングのタブレット", ROOM.living, "リビング");
export const livingWall = device(2, "リビングの壁", ROOM.living, "リビング");
export const bedroom = device(3, "寝室のタブレット", ROOM.bedroom, "寝室");
export const kitchen = device(4, "台所のタブレット", ROOM.kitchen, "台所");

/** 端末を、送り主にする。 */
export function as(target: DirectoryDevice): DevicePrincipal {
  return devicePrincipal({ deviceId: target.id, name: target.name, roomId: target.roomId });
}

// --- 知らせの道 ---

export type TestBus = {
  on<Name extends keyof DomainEvents>(
    name: Name,
    listener: (payload: DomainEvents[Name]) => void | Promise<void>,
  ): () => void;
  emit<Name extends keyof DomainEvents>(name: Name, payload: DomainEvents[Name]): Promise<void>;
  /** いま聞いている数。 */
  listenerCount(): number;
};

/** platform/events とは別の、知らせの道。api のプロセスが分かれているのと同じにする。 */
export function createBus(): TestBus {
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
    listenerCount() {
      return [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
    },
  };
}

// --- 家（ports の作り物）と api ---

export type Sent = {
  deviceIds: string[];
  userIds: string[];
  call: Call;
};

/** api が何台あっても同じ物を見る所: 端末と人の一覧・在席・送られた合図。 */
export type Home = {
  devices: DirectoryDevice[];
  /** つながっている端末の id。試験が足し引きする。 */
  online: Set<string>;
  /** 家の人（ログインしたことのある利用者）。 */
  users: DirectoryUser[];
  /** いま画面を開いている人の id。試験が足し引きする。 */
  onlineUsers: Set<string>;
  /** 送られた合図（送られた順）。 */
  sent: Sent[];
  ports: CallPorts;
};

/** 既定は、4 台とも つながっている家。人は 2 人いるが、誰も画面を開いていない。 */
export function createHome(devices = [living, livingWall, bedroom, kitchen]): Home {
  const home: Home = {
    devices: devices.map((d) => ({ ...d })),
    online: new Set(devices.map((d) => d.id)),
    users: [adminUser, memberUser].map((user) => ({ id: user.userId, name: user.name })),
    onlineUsers: new Set(),
    sent: [],
    ports: {
      listDevices: async () => home.devices.map((d) => ({ ...d })),
      onlineDeviceIds: async () => [...home.online],
      listUsers: async () => home.users.map((u) => ({ ...u })),
      onlineUserIds: async () => [...home.onlineUsers],
      async notify(audience, message) {
        // 合図は、約束（`realtimeServerMessageSchema`）に合う形で出ていること
        const parsed: RealtimeServerMessage = realtimeServerMessageSchema.parse(message);
        if (parsed.type !== "call") throw new Error(`通話でない合図: ${parsed.type}`);
        home.sent.push({
          deviceIds: [...audience.deviceIds].sort(),
          userIds: [...audience.userIds].sort(),
          call: parsed.call,
        });
      },
    },
  };
  return home;
}

export type Api = {
  home: Home;
  bus: TestBus;
  calls: ReturnType<typeof createCalls>;
  request(
    principal: Principal | null,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response>;
  /** かける。201 で返った物。 */
  start(principal: Principal, body: StartCallRequest): Promise<JoinCallResponse>;
  /** 出る。200 で返った物。 */
  answer(principal: Principal, callId: string): Promise<JoinCallResponse>;
  /** 途中から入る。200 で返った物。 */
  join(principal: Principal, callId: string): Promise<JoinCallResponse>;
  decline(principal: Principal, callId: string): Promise<Call>;
  leave(principal: Principal, callId: string): Promise<Call>;
  current(principal: Principal): Promise<Call | null>;
  /** 家の中で続いている通話の全部。 */
  ongoing(principal: Principal): Promise<Call[]>;
};

/**
 * api を 1 台立てる（裏の仕事は、試験が `calls.start()` か `calls.tick()` で動かす）。
 * 同じ `home` を渡すと、同じ DB・同じ家を見る別の api になる。
 */
export function createApi(options: CallOptions = {}, home: Home = createHome()): Api {
  const bus = createBus();
  const calls = createCalls(home.ports, { bus, ...options });
  onCleanup(() => calls.stop());

  function request(principal: Principal | null, method: string, path: string, body?: unknown) {
    return Promise.resolve(
      appAs(principal, calls.routes).request(path, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
      }),
    );
  }

  async function ok(res: Response, status: number): Promise<unknown> {
    const body = await res.json();
    if (res.status !== status) {
      throw new Error(`${status} のはずが ${res.status}: ${JSON.stringify(body)}`);
    }
    return body;
  }

  return {
    home,
    bus,
    calls,
    request,
    async start(principal, body) {
      const res = await request(principal, "POST", "/", body);
      return joinCallResponseSchema.parse(await ok(res, 201));
    },
    async answer(principal, callId) {
      const res = await request(principal, "POST", `/${callId}/answer`);
      return joinCallResponseSchema.parse(await ok(res, 200));
    },
    async join(principal, callId) {
      const res = await request(principal, "POST", `/${callId}/join`);
      return joinCallResponseSchema.parse(await ok(res, 200));
    },
    async decline(principal, callId) {
      const res = await request(principal, "POST", `/${callId}/decline`);
      return callResponseSchema.parse(await ok(res, 200)).call;
    },
    async leave(principal, callId) {
      const res = await request(principal, "POST", `/${callId}/leave`);
      return callResponseSchema.parse(await ok(res, 200)).call;
    },
    async current(principal) {
      const res = await request(principal, "GET", "/current");
      return currentCallResponseSchema.parse(await ok(res, 200)).call;
    },
    async ongoing(principal) {
      const res = await request(principal, "GET", "/ongoing");
      return ongoingCallsResponseSchema.parse(await ok(res, 200)).calls;
    },
  };
}

/** 失敗の返事の `[status, code]`。 */
export async function failure(res: Response | Promise<Response>): Promise<[number, string]> {
  const settled = await res;
  return [settled.status, errorResponseSchema.parse(await settled.json()).error.code];
}

// --- 通話の中身を見る ---

/** 端末（か、利用者の id）の参加者。 */
export function participantOf(call: Call, who: DirectoryDevice | string): CallParticipant {
  const found = call.participants.find((p) =>
    typeof who === "string" ? p.userId === who : p.deviceId === who.id,
  );
  if (!found) throw new Error("その参加者はいない");
  return found;
}

/** 参加者の状態を、名前で引けるようにしたもの。 */
export function states(call: Call): Record<string, CallParticipantState> {
  return Object.fromEntries(call.participants.map((p) => [p.name, p.state]));
}

/** DB にある、その通話のいまの形（`GET /current` は、終わった通話を返さないので）。 */
export async function stored(callId: string) {
  return await db.call.findUniqueOrThrow({
    where: { id: callId },
    include: { participants: true },
  });
}

/** 端末が、終わっていない通話に（呼び出し中か、入って）いる数。 */
export async function unfinishedCount(target: DirectoryDevice): Promise<number> {
  return await db.callParticipant.count({
    where: {
      deviceId: target.id,
      state: { in: ["ringing", "joined"] },
      call: { status: { not: "ended" } },
    },
  });
}

// --- LiveKit（本物） ---

const livekit = new RoomServiceClient(env.LIVEKIT_URL, env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);

/** 誰も聞いていないポート。LiveKit が動いていない時と同じになる。 */
export const DEAD_LIVEKIT = {
  url: "http://127.0.0.1:9",
  apiKey: env.LIVEKIT_API_KEY,
  apiSecret: env.LIVEKIT_API_SECRET,
};

/** LiveKit に、その通話の部屋があるか。 */
export async function roomExists(callId: string): Promise<boolean> {
  return (await livekit.listRooms([callId])).some((room) => room.name === callId);
}

/** LiveKit に、その通話の部屋を作る（消したはずの部屋が、また出来た時を作る）。 */
export async function recreateRoom(callId: string): Promise<void> {
  await livekit.createRoom({ name: callId, emptyTimeout: 30 });
}

/** トークンの中身。署名も確かめる。 */
export async function decodeToken(token: string) {
  const verifier = new TokenVerifier(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  return await verifier.verify(token);
}

/**
 * トークンで、LiveKit の部屋に本当に入る（合図の WebSocket だけ。映像・音声は流さない）。
 * LiveKit が見た参加者（名乗りと、送れるか）を返す。`leave` で出る。
 */
export async function enterRoom(callId: string, token: string) {
  const url = new URL("/rtc", env.LIVEKIT_URL.replace(/^http/, "ws"));
  url.search = new URLSearchParams({
    access_token: token,
    auto_subscribe: "1",
    sdk: "js",
    version: "2.9.0",
    protocol: "15",
  }).toString();
  const socket = new WebSocket(url);
  const closed = new Promise<void>((resolve) => socket.addEventListener("close", () => resolve()));
  let refused = false;
  socket.addEventListener("error", () => {
    refused = true;
  });
  async function leave(): Promise<void> {
    socket.close();
    await closed;
  }
  onCleanup(leave);

  const { identity } = await decodeToken(token).then((claims) => ({ identity: claims.sub ?? "" }));
  await until(async () => {
    if (refused) throw new Error("LiveKit が、そのトークンを断った");
    return (await livekit.listParticipants(callId)).some((p) => p.identity === identity);
  }, "LiveKit の部屋に入る");
  const seen = await livekit.getParticipant(callId, identity);
  return {
    identity: seen.identity,
    name: seen.name,
    canPublish: seen.permission?.canPublish ?? null,
    canSubscribe: seen.permission?.canSubscribe ?? null,
    /** 部屋から出て、LiveKit からいなくなるまで待つ。 */
    async leave(): Promise<void> {
      await leave();
      await until(
        async () => !(await livekit.listParticipants(callId)).some((p) => p.identity === identity),
        "LiveKit の部屋から出る",
      );
    },
  };
}

/** LiveKit が送るのと同じ形の webhook（本文と、署名のヘッダ）。 */
export async function signedWebhook(
  payload: unknown,
  secret = env.LIVEKIT_API_SECRET,
): Promise<{ body: string; authorization: string }> {
  const body = JSON.stringify(payload);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const token = new AccessToken(env.LIVEKIT_API_KEY, secret);
  token.sha256 = Buffer.from(digest).toString("base64");
  return { body, authorization: await token.toJwt() };
}

/** webhook を、LiveKit と同じ出し方で送る。 */
export function postWebhook(
  api: Api,
  body: string,
  authorization: string | undefined,
): Promise<Response> {
  return Promise.resolve(
    appAs(null, api.calls.routes).request("/livekit/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/webhook+json",
        ...(authorization === undefined ? {} : { authorization }),
      },
      body,
    }),
  );
}

/** 「参加者が部屋から出た」の webhook を、正しい署名で送る。 */
export async function participantLeft(
  api: Api,
  callId: string,
  participantId: string,
  event = "participant_left",
): Promise<Response> {
  const { body, authorization } = await signedWebhook({
    event,
    room: { sid: "RM_test", name: callId },
    participant: { sid: "PA_test", identity: participantId },
    id: "EV_test",
    createdAt: String(Math.floor(Date.now() / 1000)),
  });
  const res = await postWebhook(api, body, authorization);
  expect(res.status).toBe(200);
  return res;
}
