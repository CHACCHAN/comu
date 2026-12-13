// つながっている WebSocket の束（ハブ）。api の 1 プロセスに 1 つ。
//
//   送る物は、全部いったん Redis の pub/sub に流し、聞こえた物を自分の WebSocket へ配る。
//   api が何台あっても同じ道を通るので、どの api につながっていても、同じ物が同じ順で届く。
//
//   在席は「この api で開いている、端末と人（利用者）の WebSocket の数」を Redis に書いて保つ（presence.ts）。
//   開いた・閉じたのたびに、いまの数を丸ごと書き直す。書くのは 1 つずつ順に行う（同時に走らせない）。
//
// 試験では、1 つのプロセスの中に何台分も作る（`createHub`）。ルートが使うのは `defaultHub`。
import {
  type Principal,
  REALTIME_CLOSE,
  REALTIME_PING_INTERVAL_SECONDS,
  REALTIME_TICKET_TTL_SECONDS,
  type RealtimeServerMessage,
  realtimeClientMessageSchema,
  realtimeServerMessageSchema,
} from "@comu/shared";
import { z } from "zod";
import { env } from "../../platform/env";
import { events } from "../../platform/events";
import { redis } from "../../platform/redis";
import { readWebBuild } from "../../platform/web-dist";
import {
  onlineDeviceIds,
  onlineNow,
  onlineUserIds,
  revokeDevice,
  sweepDeadInstances,
  syncInstance,
  userEntry,
} from "./presence";
import { channelName, createSubscriber, type Subscriber } from "./subscriber";

/** サーバーが閉じる時のコード（`REALTIME_CLOSE` のほか）。どれも、画面はつなぎ直せばよい。 */
export const HUB_CLOSE = {
  /** api が止まる。 */
  goingAway: 1001,
  /** `ping` が来なくなった。 */
  idle: 1008,
  /** api の中で失敗した。 */
  failed: 1011,
  /** Redis の知らせを聞き逃したかもしれない。つなぎ直して、`hello` からやり直してもらう。 */
  resync: 1012,
} as const;

/** 知らせの道（platform/events）。試験では、api ごとに別の道を渡して、プロセスが分かれているのと同じにする。 */
export type Bus = Pick<typeof events, "on" | "emit">;

export type HubOptions = {
  bus?: Bus;
  /** 配っている画面の版（`hello` に入れる）。既定は、配っている画面（`WEB_DIST`）から読む。開発では null。 */
  webBuild?: () => Promise<string | null>;
  /** 「生きている」と Redis に書く間隔。同じ間隔で、落ちた api の分も掃く。 */
  heartbeatMs?: number;
  /** この長さ「生きている」と書かなかった api は、落ちたと見なす。 */
  staleAfterMs?: number;
  /** この長さ何も送ってこない WebSocket は閉じる。 */
  idleTimeoutMs?: number;
  /** 何も送ってこない WebSocket を探す間隔。 */
  idleCheckMs?: number;
  /** Redis の知らせを聞く接続が切れた時、作り直すまでの間。 */
  resubscribeMs?: number;
};

/** ハブが WebSocket に求めるもの（Hono の WSContext を、ルートがこの形にして渡す）。 */
export type HubSocket = {
  send(data: string): void;
  close(code: number, reason: string): void;
};

/** WebSocket に起きたことを、ハブへ伝える口。 */
export type HubConnection = {
  message(data: unknown): void;
  closed(): void;
};

/** 送る相手。端末は deviceId、利用者は userId で選ぶ（その端末・利用者の、開いている WebSocket の全部に届く）。 */
export type Audience = { deviceIds: string[]; userIds: string[] };

export type Hub = {
  /** 聞き始める（platform/events と Redis）。何度呼んでもよい。 */
  start(): Promise<void>;
  /** つながっている WebSocket を閉じ、在席から外し、聞くのをやめる。何度呼んでもよい。 */
  stop(): Promise<void>;
  /** 切符を確かめ終えた WebSocket を受け取る。 */
  connect(principal: Principal, socket: HubSocket): HubConnection;
  /** 選んだ相手にだけ送る（どの api につながっていても届く）。つながっていない相手には、届かないだけ。 */
  sendTo(audience: Audience, message: RealtimeServerMessage): Promise<void>;
  /** 動いている間だけある。Redis の接続の名前（`comu-realtime-<id>`）にも使う。 */
  readonly instanceId: string | null;
};

type Connection = {
  socket: HubSocket;
  /** 端末（タブレット）なら、その id。 */
  deviceId: string | null;
  /** 利用者（ブラウザ）なら、その id。端末と同じに、在席に数える（開いている間は、通話で呼び出せる）。 */
  userId: string | null;
  /** `opening` は `hello` を送る前。その間に来た物は `pending` にためて、`hello` の後で送る。 */
  state: "opening" | "open" | "closed";
  pending: string[];
  lastSeenAt: number;
};

// Redis の pub/sub を通る物。在席の知らせは Lua（presence.ts）が同じ形で流す。
const fanoutSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("send"),
    message: realtimeServerMessageSchema,
    /** 無ければ全員。あれば、その端末と利用者だけ。 */
    to: z.object({ deviceIds: z.array(z.uuid()), userIds: z.array(z.uuid()) }).optional(),
    /** あれば、端末（タブレット）にだけ。人の画面（スマホ・パソコン）には、送らない。 */
    only: z.literal("devices").optional(),
  }),
  z.object({ kind: z.literal("revoke"), deviceId: z.uuid() }),
]);
type Fanout = z.infer<typeof fanoutSchema>;

/** これより長いメッセージは読まない（`ping` しか来ないはず）。 */
const MAX_CLIENT_MESSAGE_LENGTH = 1024;

const IGNORED: HubConnection = { message() {}, closed() {} };

export function createHub(options: HubOptions = {}): Hub {
  const bus = options.bus ?? events;
  // 画面の版は、api が動いている間は変わらないので、1 度だけ読む
  let webBuildOnce: Promise<string | null> | undefined;
  const webBuild = () => {
    webBuildOnce ??= (options.webBuild ?? (() => readWebBuild(env.WEB_DIST)))();
    return webBuildOnce;
  };
  const heartbeatMs = options.heartbeatMs ?? 15_000;
  const staleAfterMs = options.staleAfterMs ?? 45_000;
  const idleTimeoutMs = options.idleTimeoutMs ?? REALTIME_PING_INTERVAL_SECONDS * 3 * 1000;
  const idleCheckMs = options.idleCheckMs ?? 5_000;
  const resubscribeMs = options.resubscribeMs ?? 1_000;
  // 消された印は、切符の期限と、在席を書き直す間隔より長く残す
  const revokedTtlMs = Math.max(REALTIME_TICKET_TTL_SECONDS * 2 * 1000, heartbeatMs * 4);
  const channel = channelName(env.REDIS_URL);

  const connections = new Set<Connection>();
  let running: {
    instanceId: string;
    subscriber: Subscriber;
    timers: ReturnType<typeof setInterval>[];
    offs: (() => void)[];
  } | null = null;
  /** 新しい WebSocket を受けるか。止め始めたら false。 */
  let accepting = false;

  // --- 順番に行う仕事（Redis の在席を書く） ---

  let chain: Promise<unknown> = Promise.resolve();
  let lifecycle: Promise<unknown> = Promise.resolve();
  /** まだ始まっていない「在席を書く」。重ねて頼まれたら、これを待ってもらう。 */
  let queuedSync: Promise<void> | null = null;

  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const run = chain.then(work);
    chain = run.catch(() => {});
    return run;
  }

  /** いまの数を Redis に書く。終わった時には、呼んだ時点の WebSocket が全部入っている。 */
  function sync(): Promise<void> {
    if (queuedSync) return queuedSync;
    const run = enqueue(async () => {
      queuedSync = null;
      await writePresence();
    });
    queuedSync = run;
    return run;
  }

  function syncInBackground(): void {
    sync().catch((error) => console.error("realtime: 在席を書けない。次の機会に書き直す", error));
  }

  async function writePresence(release = false): Promise<void> {
    if (!running) return;
    const counts = new Map<string, number>();
    for (const connection of connections) {
      const entry =
        connection.deviceId ?? (connection.userId === null ? null : userEntry(connection.userId));
      if (entry !== null) counts.set(entry, (counts.get(entry) ?? 0) + 1);
    }
    const { offline, revoked } = await syncInstance({
      instanceId: running.instanceId,
      channel,
      counts,
      release,
    });
    for (const deviceId of revoked) closeDevice(deviceId);
    await emitOffline(offline);
  }

  async function sweep(): Promise<void> {
    await emitOffline(await sweepDeadInstances({ channel, staleAfterMs }));
  }

  async function emitOffline(deviceIds: string[]): Promise<void> {
    const at = new Date();
    for (const deviceId of deviceIds) await bus.emit("device.offline", { deviceId, at });
  }

  // --- WebSocket ---

  async function open(connection: Connection): Promise<void> {
    try {
      // 先に在席へ入れる（消された端末なら、ここで閉じられる）。hello には自分も入る
      await sync();
      if (connection.state !== "opening") return;
      const [online, build] = await Promise.all([onlineNow(), webBuild()]);
      if (connection.state !== "opening") return;
      connection.state = "open";
      const hello: RealtimeServerMessage = {
        type: "hello",
        onlineDeviceIds: online.deviceIds,
        onlineUserIds: online.userIds,
        // 画面を配っている時だけ（開発では、付けない）
        ...(build === null ? {} : { webBuild: build }),
      };
      for (const text of [JSON.stringify(hello), ...connection.pending]) send(connection, text);
      connection.pending = [];
    } catch (error) {
      console.error("realtime: WebSocket を始められない", error);
      drop(connection, HUB_CLOSE.failed, "failed");
    }
  }

  /** 1 本への送信の失敗で、ほかへ配るのを止めない。 */
  function send(connection: Connection, text: string): void {
    try {
      connection.socket.send(text);
    } catch (error) {
      console.error("realtime: WebSocket に送れない", error);
    }
  }

  function deliver(connection: Connection, text: string): void {
    if (connection.state === "opening") connection.pending.push(text);
    else if (connection.state === "open") send(connection, text);
  }

  function receive(connection: Connection, data: unknown): void {
    if (connection.state === "closed") return;
    if (typeof data !== "string" || data.length > MAX_CLIENT_MESSAGE_LENGTH) return;
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    const parsed = realtimeClientMessageSchema.safeParse(json);
    // 読めない物は捨てる。生きている印にもしない
    if (!parsed.success) return;
    connection.lastSeenAt = Date.now();
    switch (parsed.data.type) {
      case "ping":
        deliver(connection, JSON.stringify({ type: "pong" } satisfies RealtimeServerMessage));
    }
  }

  /** ハブから外す。外せた 1 回だけ true。 */
  function detach(connection: Connection): boolean {
    if (connection.state === "closed") return false;
    connection.state = "closed";
    connection.pending = [];
    connections.delete(connection);
    return true;
  }

  /** サーバーから閉じる。相手が返事をしなくても、在席からはすぐ外す。 */
  function drop(connection: Connection, code: number, reason: string): void {
    if (!detach(connection)) return;
    try {
      connection.socket.close(code, reason);
    } catch (error) {
      console.error("realtime: WebSocket を閉じられない", error);
    }
    syncInBackground();
  }

  function closeDevice(deviceId: string): void {
    for (const connection of [...connections]) {
      if (connection.deviceId === deviceId) drop(connection, REALTIME_CLOSE.revoked, "revoked");
    }
  }

  function dropAll(code: number, reason: string): void {
    for (const connection of [...connections]) drop(connection, code, reason);
  }

  // Bun の WebSocket にも idleTimeout（既定 120 秒）があるが、Bun が自分で送る ping にブラウザが
  // 返事をするだけで延びる（画面が固まっていても切れない）。だから「ping のメッセージが来ているか」を、ここで見る。
  function dropIdle(): void {
    const limit = Date.now() - idleTimeoutMs;
    for (const connection of [...connections]) {
      if (connection.lastSeenAt < limit) drop(connection, HUB_CLOSE.idle, "idle");
    }
  }

  // --- api どうしの知らせ ---

  async function publish(fanout: Fanout): Promise<void> {
    await redis.publish(channel, JSON.stringify(fanout));
  }

  function onFanout(raw: string): void {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = fanoutSchema.safeParse(json);
    if (!parsed.success) return;
    if (parsed.data.kind === "revoke") {
      closeDevice(parsed.data.deviceId);
      return;
    }
    const text = JSON.stringify(parsed.data.message);
    const { to, only } = parsed.data;
    for (const connection of connections) {
      if (only === "devices" && connection.deviceId === null) continue;
      const wanted =
        to === undefined ||
        (connection.deviceId !== null && to.deviceIds.includes(connection.deviceId)) ||
        (connection.userId !== null && to.userIds.includes(connection.userId));
      if (wanted) deliver(connection, text);
    }
  }

  function heartbeat(): void {
    sync()
      .then(() => enqueue(sweep))
      .catch((error) => console.error("realtime: 在席を書けない。次の機会に書き直す", error));
  }

  // --- 始める・止める ---

  async function start(): Promise<void> {
    if (running) return;
    const instanceId = crypto.randomUUID();
    const subscriber = createSubscriber({
      redisUrl: env.REDIS_URL,
      channel,
      clientName: `comu-realtime-${instanceId}`,
      retryMs: resubscribeMs,
      onMessage: onFanout,
      // 聞き逃した知らせは取り戻せないので、つなぎ直してもらう（新しい `hello` で、いまの在席が届く）
      onResubscribed: () => dropAll(HUB_CLOSE.resync, "resync"),
    });
    await subscriber.start();
    running = { instanceId, subscriber, timers: [], offs: [] };
    try {
      await enqueue(async () => {
        await writePresence();
        await sweep();
      });
    } catch (error) {
      running = null;
      await subscriber.stop();
      throw error;
    }
    running.offs = [
      bus.on("rooms.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "rooms" } }),
      ),
      bus.on("devices.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "devices" } }),
      ),
      bus.on("sounds.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "sounds" } }),
      ),
      bus.on("users.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "users" } }),
      ),
      bus.on("calls.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "calls" } }),
      ),
      bus.on("home.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "home" } }),
      ),
      bus.on("cameras.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "cameras" } }),
      ),
      bus.on("switches.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "switches" } }),
      ),
      bus.on("car.changed", () =>
        publish({ kind: "send", message: { type: "changed", topic: "car" } }),
      ),
      // 地震の知らせ（緊急地震速報・その取り消し・地震情報）は、タブレットだけの働き（利用者が決めた）
      bus.on("home.alert", ({ alert }) =>
        publish({ kind: "send", message: { type: "alert", alert }, only: "devices" }),
      ),
      bus.on("device.deleted", ({ deviceId }) =>
        revokeDevice({ deviceId, channel, ttlMs: revokedTtlMs }),
      ),
    ];
    running.timers = [setInterval(heartbeat, heartbeatMs), setInterval(dropIdle, idleCheckMs)];
    accepting = true;
  }

  async function stop(): Promise<void> {
    if (!running) return;
    const { subscriber, timers, offs } = running;
    accepting = false;
    for (const timer of timers) clearInterval(timer);
    for (const off of offs) off();
    dropAll(HUB_CLOSE.goingAway, "going away");
    try {
      // この api の分を全部外す（最後の接続だった端末は、ここで「切れた」になる）
      await enqueue(() => writePresence(true));
    } catch (error) {
      console.error("realtime: 在席から外せない。ほかの api が、後で掃く", error);
    }
    running = null;
    await subscriber.stop();
  }

  /** 始める・止めるは、重ならないように 1 つずつ行う。 */
  function serialized(work: () => Promise<void>): () => Promise<void> {
    return () => {
      const run = lifecycle.then(work);
      lifecycle = run.catch(() => {});
      return run;
    };
  }

  return {
    start: serialized(start),
    stop: serialized(stop),

    connect(principal, socket) {
      if (!accepting) {
        socket.close(HUB_CLOSE.goingAway, "going away");
        return IGNORED;
      }
      const connection: Connection = {
        socket,
        deviceId: principal.kind === "device" ? principal.deviceId : null,
        userId: principal.kind === "user" ? principal.userId : null,
        state: "opening",
        pending: [],
        lastSeenAt: Date.now(),
      };
      connections.add(connection);
      void open(connection);
      return {
        message: (data) => receive(connection, data),
        closed: () => {
          if (detach(connection)) syncInBackground();
        },
      };
    },

    async sendTo(audience, message) {
      if (audience.deviceIds.length === 0 && audience.userIds.length === 0) return;
      await publish({ kind: "send", message, to: audience });
    },

    get instanceId() {
      return running?.instanceId ?? null;
    },
  };
}

/** ルート（routes.ts）と、サーバーの起動（src/index.ts）が使うハブ。 */
export const defaultHub = createHub();

/** 聞き始める（platform/events と Redis）。サーバーを立てる時に 1 度呼ぶ。 */
export async function startRealtime(): Promise<void> {
  await defaultHub.start();
}

/** 選んだ端末と利用者にだけ送る。ほかのモジュールへは、app.ts がこれを渡す。 */
export async function sendRealtime(
  audience: Audience,
  message: RealtimeServerMessage,
): Promise<void> {
  await defaultHub.sendTo(audience, message);
}

/** いまつながっている端末（タブレット）の id。 */
export async function listOnlineDeviceIds(): Promise<string[]> {
  return await onlineDeviceIds();
}

/** いま画面を開いている人（ログインした利用者）の id。 */
export async function listOnlineUserIds(): Promise<string[]> {
  return await onlineUserIds();
}

/** つながっている WebSocket を閉じ、在席から外し、聞くのをやめる。サーバーを止める時に呼ぶ。 */
export async function stopRealtime(): Promise<void> {
  await defaultHub.stop();
}
