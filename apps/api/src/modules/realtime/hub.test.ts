import { afterEach, beforeEach, expect, test } from "bun:test";
import { REALTIME_CLOSE, type RealtimeServerMessage } from "@comu/shared";
import { adminUser, devicePrincipal, memberUser, resetRedis } from "../../../test/helpers";
import { events } from "../../platform/events";
import { redis } from "../../platform/redis";
import { HUB_CLOSE } from "./hub";
import { realtimeRoutes, startRealtime, stopRealtime } from "./index";
import { sweepDeadInstances, syncInstance, userEntry } from "./presence";
import { channelName } from "./subscriber";
import {
  cleanup,
  createBus,
  dumpPresence,
  killRedisClient,
  offlineEvents,
  onCleanup,
  rawRedis,
  serve,
  startInstance,
  until,
} from "./test-support";

const REDIS_URL = process.env.REDIS_URL ?? "";
const ONLINE_KEY = "realtime:presence:online";
const INSTANCES_KEY = "realtime:presence:instances";

const tablet = devicePrincipal();
const bedroom = devicePrincipal({
  deviceId: "01900000-0000-7000-8000-0000000000d2",
  name: "寝室のタブレット",
});

const PING = JSON.stringify({ type: "ping" });

function presence(deviceId: string, online: boolean): RealtimeServerMessage {
  return { type: "presence", deviceId, online };
}

function userPresence(userId: string, online: boolean): RealtimeServerMessage {
  return { type: "userPresence", userId, online };
}

/** 在席の合計（Redis）の中の、人の分。 */
function usersOnline(...users: { userId: string }[]): Record<string, string> {
  return Object.fromEntries(users.map((user) => [userEntry(user.userId), "1"]));
}

function changed(
  topic: "rooms" | "devices" | "sounds" | "users" | "calls" | "home" | "cameras",
): RealtimeServerMessage {
  return { type: "changed", topic };
}

beforeEach(resetRedis);
afterEach(cleanup);

test("画面を配っている時は、hello に画面の版が入る（タブレットが、新しい版に気づくため）", async () => {
  const api = await startInstance({ webBuild: async () => "build-1" });

  const client = await api.connect(adminUser);
  expect(await client.next()).toEqual({ type: "hello", onlineDeviceIds: [], webBuild: "build-1" });
});

test("つなぐと hello でいまの在席が届き、端末がつながる・切れるが全員に届く。切れたら device.offline を知らせる", async () => {
  await startRealtime();
  onCleanup(stopRealtime);
  const api = serve(realtimeRoutes);
  const offline = offlineEvents();

  const admin = await api.connect(adminUser);
  expect(await admin.next()).toEqual({ type: "hello", onlineDeviceIds: [] });
  // 人（利用者）も在席に数える（別の試験で見る）。端末は、まだいない
  expect(await redis.hgetall(ONLINE_KEY)).toEqual(usersOnline(adminUser));

  const wall = await api.connect(tablet);
  expect(await wall.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.deviceId] });
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  // 自分がつながったことは、端末自身にも届く
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));

  // 後から来た画面にも、いまの在席が分かる
  const member = await api.connect(memberUser);
  expect(await member.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.deviceId] });

  const before = Date.now();
  wall.socket.close();
  expect(await admin.next()).toEqual(presence(tablet.deviceId, false));
  expect(await member.next()).toEqual(presence(tablet.deviceId, false));
  await until(() => offline.length === 1, "device.offline が知らされる");
  expect(offline[0]?.deviceId).toBe(tablet.deviceId);
  expect(offline[0]?.at.getTime()).toBeGreaterThanOrEqual(before);
  expect(offline[0]?.at.getTime()).toBeLessThanOrEqual(Date.now());
  expect(await redis.hgetall(ONLINE_KEY)).toEqual(usersOnline(adminUser, memberUser));
});

test("人（利用者）も在席に数える: 画面をいくつ開いていても 1 人。最後の 1 つを閉じると「いなくなった」が届く", async () => {
  const a = await startInstance();
  const b = await startInstance({ bus: createBus() });
  const offline = offlineEvents();

  // タブレットにも、人がつながった・いなくなったが届く（タブレットから、人を呼び出せるように）
  const wall = await a.connect(tablet);
  expect(await wall.nextRaw()).toEqual({
    type: "hello",
    onlineDeviceIds: [tablet.deviceId],
    onlineUserIds: [],
  });
  expect(await wall.nextRaw()).toEqual(presence(tablet.deviceId, true));

  const phone = await a.connect(memberUser);
  // hello には、自分も入っている。自分がつながったことは、自分にも届く
  expect(await phone.nextRaw()).toEqual({
    type: "hello",
    onlineDeviceIds: [tablet.deviceId],
    onlineUserIds: [memberUser.userId],
  });
  expect(await phone.nextRaw()).toEqual(userPresence(memberUser.userId, true));
  expect(await wall.nextRaw()).toEqual(userPresence(memberUser.userId, true));

  // 同じ人が、もう 1 つの画面（パソコン）を、別の api につなぐ。「つながった」は、もう送らない
  const pc = await b.connect(memberUser);
  expect(await pc.nextRaw()).toEqual({
    type: "hello",
    onlineDeviceIds: [tablet.deviceId],
    onlineUserIds: [memberUser.userId],
  });
  expect(await redis.hget(ONLINE_KEY, userEntry(memberUser.userId))).toBe("2");
  await events.emit("rooms.changed", {});
  for (const client of [wall, phone, pc]) expect(await client.nextRaw()).toEqual(changed("rooms"));

  // 1 つ閉じても、まだいる
  phone.socket.close();
  await until(
    async () => (await redis.hget(ONLINE_KEY, userEntry(memberUser.userId))) === "1",
    "1 つに減る",
  );
  await events.emit("devices.changed", {});
  expect(await wall.nextRaw()).toEqual(changed("devices"));
  expect(await pc.nextRaw()).toEqual(changed("devices"));

  // 後から来た人にも、いまいる人が分かる
  const admin = await a.connect(adminUser);
  const hello = await admin.nextRaw();
  expect(hello).toMatchObject({ type: "hello", onlineDeviceIds: [tablet.deviceId] });
  // 並ぶ順は、決まっていない
  expect(hello.type === "hello" && [...(hello.onlineUserIds ?? [])].sort()).toEqual(
    [adminUser.userId, memberUser.userId].sort(),
  );
  expect(await admin.nextRaw()).toEqual(userPresence(adminUser.userId, true));
  expect(await wall.nextRaw()).toEqual(userPresence(adminUser.userId, true));

  // 最後の 1 つを閉じると、いなくなった
  pc.socket.close();
  expect(await wall.nextRaw()).toEqual(userPresence(memberUser.userId, false));
  expect(await admin.nextRaw()).toEqual(userPresence(memberUser.userId, false));
  expect(await redis.hgetall(ONLINE_KEY)).toEqual({
    [tablet.deviceId]: "1",
    ...usersOnline(adminUser),
  });
  // device.offline（最後につながった時を残す）は、端末だけ
  expect(offline).toEqual([]);
});

test("api が落ちた・止まった時も、そこにつながっていた人は、いなくなったことになる", async () => {
  const fast = { heartbeatMs: 30, staleAfterMs: 300 };
  const a = await startInstance(fast);
  // b は、WebSocket が開いた・閉じた時にしか「生きている」と書かない（= その後は落ちたのと同じ）
  const b = await startInstance({ bus: createBus(), heartbeatMs: 1_000_000 });
  const offline = offlineEvents();

  const wall = await a.join(tablet);
  expect(await wall.nextRaw()).toEqual(presence(tablet.deviceId, true));
  await b.join(memberUser);
  expect(await wall.nextRaw()).toEqual(userPresence(memberUser.userId, true));

  // b が黙ったまま staleAfterMs が過ぎると、a が掃く
  expect(await wall.nextRaw()).toEqual(userPresence(memberUser.userId, false));
  expect(await redis.hgetall(ONLINE_KEY)).toEqual({ [tablet.deviceId]: "1" });
  expect(offline).toEqual([]);

  // 止める時は、自分で外す
  const c = await startInstance({ bus: createBus() });
  await c.join(adminUser);
  expect(await wall.nextRaw()).toEqual(userPresence(adminUser.userId, true));
  await c.hub.stop();
  expect(await wall.nextRaw()).toEqual(userPresence(adminUser.userId, false));
});

test("ping には pong を返す。読めない物が来ても落ちず、つながったまま", async () => {
  const api = await startInstance();

  const client = await api.connect(adminUser);
  // つながってすぐ送っても、先に届くのは hello
  await client.send(PING);
  expect(await client.next()).toEqual({ type: "hello", onlineDeviceIds: [] });
  expect(await client.next()).toEqual({ type: "pong" });

  await client.send("not json");
  await client.send("[]");
  await client.send(JSON.stringify({ type: "nope" }));
  await client.send(JSON.stringify({ type: "ping", extra: "x".repeat(5000) }));
  await client.send(new Uint8Array([1, 2, 3]));
  await client.send(PING);
  expect(await client.next()).toEqual({ type: "pong" });
  expect(client.inbox).toEqual([]);
  expect(client.socket.readyState).toBe(WebSocket.OPEN);
});

test("同じ端末が 2 本つないでいる間は、1 本閉じても「切れた」にならない", async () => {
  const api = await startInstance();
  const offline = offlineEvents();
  const admin = await api.join(adminUser);

  const first = await api.join(tablet);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  const second = await api.join(tablet);
  expect(await redis.hget(ONLINE_KEY, tablet.deviceId)).toBe("2");
  // 2 本目では「つながった」を送らない（次に届くのは、いま流した changed）
  await events.emit("rooms.changed", {});
  expect(await admin.next()).toEqual(changed("rooms"));

  first.socket.close();
  await until(async () => (await redis.hget(ONLINE_KEY, tablet.deviceId)) === "1", "1 本に減る");
  await events.emit("devices.changed", {});
  expect(await admin.next()).toEqual(changed("devices"));
  expect(offline).toEqual([]);

  second.socket.close();
  expect(await admin.next()).toEqual(presence(tablet.deviceId, false));
  await until(() => offline.length === 1, "device.offline が知らされる");
  expect(offline.map((event) => event.deviceId)).toEqual([tablet.deviceId]);
});

test("rooms.changed・devices.changed・sounds.changed・users.changed は、つながっている全員に changed で届く", async () => {
  const api = await startInstance();
  const admin = await api.join(adminUser);
  const wall = await api.join(tablet);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));

  await events.emit("rooms.changed", {});
  await events.emit("devices.changed", {});
  await events.emit("sounds.changed", {});
  await events.emit("users.changed", {});
  await events.emit("calls.changed", {});
  await events.emit("home.changed", {});
  await events.emit("cameras.changed", {});
  for (const client of [admin, wall]) {
    expect(await client.next()).toEqual(changed("rooms"));
    expect(await client.next()).toEqual(changed("devices"));
    expect(await client.next()).toEqual(changed("sounds"));
    expect(await client.next()).toEqual(changed("users"));
    expect(await client.next()).toEqual(changed("calls"));
    expect(await client.next()).toEqual(changed("home"));
    expect(await client.next()).toEqual(changed("cameras"));
  }
});

test("home.alert（地震の知らせ）は、端末（タブレット）にだけ alert で届く。人の画面には、届かない", async () => {
  const api = await startInstance();
  const admin = await api.join(adminUser);
  const wall = await api.join(tablet);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));

  const eew = {
    kind: "eew" as const,
    id: "eew-1",
    eventId: "20261119022225",
    cancelled: false,
    issuedAt: "2026-11-18T17:22:30.000Z",
    hypocenter: "千葉県東方沖",
    areas: [{ name: "千葉県北東部", scaleFrom: 45, scaleTo: 50, mine: true }],
  };
  const cancelled = { ...eew, id: "eew-2", cancelled: true, areas: [] };
  const quake = {
    kind: "quake" as const,
    id: "quake-1",
    occurredAt: "2026-11-18T17:22:00.000Z",
    hypocenter: "千葉県東方沖",
    magnitude: 5.8,
    maxScale: 45,
    localScale: 40,
    localName: "千葉",
    tsunami: "none" as const,
  };
  await events.emit("home.alert", { alert: eew });
  await events.emit("home.alert", { alert: cancelled });
  await events.emit("home.alert", { alert: quake });
  expect(await wall.next()).toEqual({ type: "alert", alert: eew });
  expect(await wall.next()).toEqual({ type: "alert", alert: cancelled });
  expect(await wall.next()).toEqual({ type: "alert", alert: quake });
  // 人の画面には、どれも届かない（次に届くのは、後から出した知らせ）
  await events.emit("home.changed", {});
  expect(await admin.next()).toEqual(changed("home"));
  expect(await wall.next()).toEqual(changed("home"));
});

test("端末が消されたら、その WebSocket は 4403 で閉じ、在席から外れる。消される前の切符も通らない", async () => {
  const api = await startInstance();
  const offline = offlineEvents();
  const admin = await api.join(adminUser);
  const wall = await api.join(tablet);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  const other = await api.join(bedroom);
  expect(await admin.next()).toEqual(presence(bedroom.deviceId, true));
  const oldTicket = await api.ticket(tablet);

  await events.emit("device.deleted", { deviceId: tablet.deviceId });
  expect(await wall.closed).toBe(REALTIME_CLOSE.revoked);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, false));

  // 消される前にもらった切符: つながるが、hello も届かずに閉じ、在席にも入らない
  const late = api.open(oldTicket);
  expect(await late.closed).toBe(REALTIME_CLOSE.revoked);
  expect(late.inbox).toEqual([]);

  const fresh = await api.connect(memberUser);
  expect(await fresh.next()).toEqual({ type: "hello", onlineDeviceIds: [bedroom.deviceId] });
  expect(await redis.hgetall(ONLINE_KEY)).toEqual({
    [bedroom.deviceId]: "1",
    ...usersOnline(adminUser, memberUser),
  });
  // ほかの端末はそのまま。管理者に余計な在席の知らせも届いていない（次に届くのは、いま流した changed）
  await events.emit("devices.changed", {});
  expect(await admin.next()).toEqual(changed("devices"));
  expect(other.socket.readyState).toBe(WebSocket.OPEN);
  // 消された端末には「最後につながった時」を残す先が無いので、device.offline は知らせない
  expect(offline).toEqual([]);
});

test("api が 2 台: 在席・changed・端末の削除が、もう 1 台につながっている相手にも届く", async () => {
  const a = await startInstance();
  const busB = createBus();
  const b = await startInstance({ bus: busB });
  const offlineA = offlineEvents();
  const offlineB = offlineEvents(busB);

  const admin = await a.join(adminUser);
  const wall = await b.connect(tablet);
  expect(await wall.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.deviceId] });
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  const member = await a.connect(memberUser);
  expect(await member.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.deviceId] });

  // a で起きたことが b の相手に、b で起きたことが a の相手に、1 度ずつ届く
  await events.emit("rooms.changed", {});
  await busB.emit("devices.changed", {});
  for (const client of [admin, member, wall]) {
    expect(await client.next()).toEqual(changed("rooms"));
    expect(await client.next()).toEqual(changed("devices"));
  }

  // a が知った削除で、b につながっている端末が閉じる
  const other = await b.join(bedroom);
  expect(await admin.next()).toEqual(presence(bedroom.deviceId, true));
  await events.emit("device.deleted", { deviceId: bedroom.deviceId });
  expect(await other.closed).toBe(REALTIME_CLOSE.revoked);
  expect(await admin.next()).toEqual(presence(bedroom.deviceId, false));

  // b で切れた端末は、a の相手にも「切れた」。device.offline を知らせるのは b だけ
  wall.socket.close();
  expect(await admin.next()).toEqual(presence(tablet.deviceId, false));
  expect(await member.next()).toEqual(presence(bedroom.deviceId, true));
  expect(await member.next()).toEqual(presence(bedroom.deviceId, false));
  expect(await member.next()).toEqual(presence(tablet.deviceId, false));
  await until(() => offlineB.length === 1, "b が device.offline を知らせる");
  expect(offlineB.map((event) => event.deviceId)).toEqual([tablet.deviceId]);
  expect(offlineA).toEqual([]);
});

test("sendTo は、選んだ端末と利用者にだけ届く（どの api につながっていても。同じ相手の全部の WebSocket に）", async () => {
  const a = await startInstance();
  const b = await startInstance({ bus: createBus() });
  const admin = await a.join(adminUser);
  const adminOtherTab = await b.join(adminUser);
  const member = await a.join(memberUser);
  const wall = await b.join(tablet);
  for (const client of [admin, adminOtherTab, member]) {
    expect(await client.next()).toEqual(presence(tablet.deviceId, true));
  }
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));
  const other = await a.join(bedroom);
  for (const client of [admin, adminOtherTab, member, wall, other]) {
    expect(await client.next()).toEqual(presence(bedroom.deviceId, true));
  }

  const at = "2026-11-26T09:00:00.000Z";
  const message: RealtimeServerMessage = {
    type: "call",
    call: {
      id: "01900000-0000-7000-8000-0000000000c1",
      kind: "call",
      status: "ringing",
      endReason: null,
      participants: [],
      createdAt: at,
      ringUntil: at,
      answeredAt: null,
      endedAt: null,
    },
  };
  await a.hub.sendTo({ deviceIds: [tablet.deviceId], userIds: [adminUser.userId] }, message);
  // 誰も選ばなければ、誰にも送らない
  await a.hub.sendTo({ deviceIds: [], userIds: [] }, message);
  await events.emit("rooms.changed", {});

  for (const client of [admin, adminOtherTab, wall]) {
    expect(await client.next()).toEqual(message);
    expect(await client.next()).toEqual(changed("rooms"));
  }
  // 選ばれなかった相手には、次の知らせだけが届く
  expect(await member.next()).toEqual(changed("rooms"));
  expect(await other.next()).toEqual(changed("rooms"));
});

test("落ちた api の分は、残った api が掃いて、「切れた」と device.offline を 1 度だけ出す。戻れば元に戻る", async () => {
  const fast = { heartbeatMs: 30, staleAfterMs: 300 };
  const busB = createBus();
  const busC = createBus();
  const a = await startInstance(fast);
  const c = await startInstance({ ...fast, bus: busC });
  // b は、始めた時と、WebSocket が開いた・閉じた時にしか「生きている」と書かない（= その後は落ちたのと同じ）
  const b = await startInstance({ bus: busB, heartbeatMs: 1_000_000 });
  const offlineA = offlineEvents();
  const offlineB = offlineEvents(busB);
  const offlineC = offlineEvents(busC);

  const admin = await a.join(adminUser);
  const watcher = await c.join(memberUser);
  await b.join(tablet);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  expect(await watcher.next()).toEqual(presence(tablet.deviceId, true));

  // b が黙ったまま staleAfterMs が過ぎると、a か c が掃く
  expect(await admin.next()).toEqual(presence(tablet.deviceId, false));
  expect(await watcher.next()).toEqual(presence(tablet.deviceId, false));
  await until(() => offlineA.length + offlineC.length === 1, "device.offline が知らされる");
  // a と c が、あと何回か掃いても、2 度目は出ない
  await Bun.sleep(fast.heartbeatMs * 4);
  expect([...offlineA, ...offlineC].map((event) => event.deviceId)).toEqual([tablet.deviceId]);
  expect(offlineB).toEqual([]);
  await events.emit("rooms.changed", {});
  expect(await admin.next()).toEqual(changed("rooms"));
  expect(await watcher.next()).toEqual(changed("rooms"));
  // 残っているのは、a と c と、そこにつながっている人だけ（端末と b の分は、掃かれた）
  expect(await dumpPresence()).toEqual({
    [INSTANCES_KEY]: expect.arrayContaining([a.hub.instanceId, c.hub.instanceId]),
    [ONLINE_KEY]: usersOnline(adminUser, memberUser),
    [`realtime:presence:instance:${a.hub.instanceId}`]: usersOnline(adminUser),
    [`realtime:presence:instance:${c.hub.instanceId}`]: usersOnline(memberUser),
  });
  expect(await redis.send("ZSCORE", [INSTANCES_KEY, b.hub.instanceId ?? ""])).toBeNull();

  // b は本当は生きていた（止まっていただけ）。次に在席を書く時に、開いている分を丸ごと書き直す
  await b.join(bedroom);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));
  expect(await admin.next()).toEqual(presence(bedroom.deviceId, true));
});

test("掃くのが同時でも、「切れた」を受け取るのは 1 つだけ", async () => {
  const channel = channelName(REDIS_URL);
  const dead = crypto.randomUUID();
  await syncInstance({ instanceId: dead, channel, counts: new Map([[tablet.deviceId, 2]]) });
  expect(await redis.hgetall(ONLINE_KEY)).toEqual({ [tablet.deviceId]: "2" });

  // まだ新しいので、掃かれない
  expect(await sweepDeadInstances({ channel, staleAfterMs: 60_000 })).toEqual([]);
  const results = await Promise.all(
    Array.from({ length: 8 }, () => sweepDeadInstances({ channel, staleAfterMs: 0 })),
  );
  expect(results.flat()).toEqual([tablet.deviceId]);
  expect(await redis.keys("*")).toEqual([]);
});

test("Redis が空になっても、次に「生きている」と書く時に在席が戻る", async () => {
  const api = await startInstance({ heartbeatMs: 30 });
  const wall = await api.join(tablet);
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));

  await resetRedis();
  // 戻った時に、もう一度「つながった」が流れる
  expect(await wall.next()).toEqual(presence(tablet.deviceId, true));
  expect(await redis.hgetall(ONLINE_KEY)).toEqual({ [tablet.deviceId]: "1" });
  const admin = await api.connect(adminUser);
  expect(await admin.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.deviceId] });
});

test("何も送ってこない WebSocket は閉じて、在席から外す。ping を送り続ける相手は残る", async () => {
  const api = await startInstance({ idleTimeoutMs: 300, idleCheckMs: 20 });
  const offline = offlineEvents();

  const admin = await api.join(adminUser);
  const pinger = setInterval(() => admin.socket.send(PING), 50);
  onCleanup(() => clearInterval(pinger));
  const openedAt = Date.now();
  const wall = await api.join(tablet);
  expect(await admin.nextEvent()).toEqual(presence(tablet.deviceId, true));

  expect(await wall.closed).toBe(HUB_CLOSE.idle);
  expect(Date.now() - openedAt).toBeGreaterThanOrEqual(300);
  expect(await admin.nextEvent()).toEqual(presence(tablet.deviceId, false));
  await until(() => offline.length === 1, "device.offline が知らされる");
  expect(admin.socket.readyState).toBe(WebSocket.OPEN);
});

test("stopRealtime は、WebSocket を閉じ、この api の在席を外して、聞くのをやめる。2 度呼んでも、また始めてもよい", async () => {
  await startRealtime();
  await startRealtime();
  onCleanup(stopRealtime);
  const api = serve(realtimeRoutes);
  const busB = createBus();
  const b = await startInstance({ bus: busB });
  const offline = offlineEvents();

  const watcher = await b.join(memberUser);
  const admin = await api.join(adminUser);
  const wall = await api.join(tablet);
  expect(await watcher.next()).toEqual(presence(tablet.deviceId, true));
  // 2 度始めても、聞いているのは 1 つ（changed は 1 つずつ届く）
  await events.emit("rooms.changed", {});
  await events.emit("devices.changed", {});
  expect(await watcher.next()).toEqual(changed("rooms"));
  expect(await watcher.next()).toEqual(changed("devices"));

  await stopRealtime();
  expect(await admin.closed).toBe(HUB_CLOSE.goingAway);
  expect(await wall.closed).toBe(HUB_CLOSE.goingAway);
  expect(await watcher.next()).toEqual(presence(tablet.deviceId, false));
  expect(offline.map((event) => event.deviceId)).toEqual([tablet.deviceId]);
  // 残るのは、b と、b につながっている人だけ
  expect(await dumpPresence()).toEqual({
    [INSTANCES_KEY]: [b.hub.instanceId],
    [ONLINE_KEY]: usersOnline(memberUser),
    [`realtime:presence:instance:${b.hub.instanceId}`]: usersOnline(memberUser),
  });
  await stopRealtime();

  // 止めた後は、知らせを流さず、WebSocket も受けない
  await events.emit("rooms.changed", {});
  await busB.emit("devices.changed", {});
  expect(await watcher.next()).toEqual(changed("devices"));
  const refused = await api.connect(adminUser);
  expect(await refused.closed).toBe(HUB_CLOSE.goingAway);
  expect(refused.inbox).toEqual([]);

  await startRealtime();
  await api.join(tablet);
  expect(await watcher.next()).toEqual(presence(tablet.deviceId, true));
});

test("知らせのチャンネルは Redis の DB の番号で分ける（pub/sub そのものは、番号で分かれない）", async () => {
  const ours = channelName(REDIS_URL);
  const devUrl = new URL(REDIS_URL);
  devUrl.pathname = "/0";
  const theirs = channelName(devUrl.href);
  expect(channelName("redis://redis:6379")).toBe("realtime:db0:fanout");
  expect(theirs).toBe("realtime:db0:fanout");
  expect(channelName("redis://user:secret@redis:6379/7?x=1")).toBe("realtime:db7:fanout");
  expect(ours).not.toBe(theirs);
  expect(() => channelName("redis://redis:6379/abc")).toThrow();

  // 別の番号（開発の 0 番）につないだ接続で、両方のチャンネルを聞く（聞くだけ。0 番には何も書かない）
  const outsider = rawRedis(devUrl.href);
  const heard: { channel: string; message: string }[] = [];
  await outsider.subscribe([ours, theirs], (message, channel) => {
    heard.push({ channel, message });
  });

  const api = await startInstance();
  const admin = await api.join(adminUser);
  await api.join(tablet);
  expect(await admin.next()).toEqual(presence(tablet.deviceId, true));

  // 番号が違っても、同じ名前のチャンネルなら聞こえてしまう。だから名前を分けてある
  const mentionsTablet = (channel: string) =>
    heard.filter((entry) => entry.channel === channel && entry.message.includes(tablet.deviceId));
  await until(() => mentionsTablet(ours).length === 1, "試験の DB のチャンネルに流れる");
  expect(mentionsTablet(theirs)).toEqual([]);

  // 逆向き: よその番号のチャンネルに流れた物は、この api の WebSocket には届かない
  const rooms = JSON.stringify({ kind: "send", message: changed("rooms") });
  const devices = JSON.stringify({ kind: "send", message: changed("devices") });
  await redis.publish(channelName("redis://redis:6379/999"), rooms);
  await redis.publish(ours, devices);
  expect(await admin.next()).toEqual(changed("devices"));
});

test("チャンネルに読めない物が流れても、落ちず、WebSocket にも出さない", async () => {
  const api = await startInstance();
  const admin = await api.join(adminUser);
  const channel = channelName(REDIS_URL);

  await redis.publish(channel, "not json");
  await redis.publish(channel, JSON.stringify({ kind: "send", message: { type: "nope" } }));
  await redis.publish(channel, JSON.stringify({ kind: "revoke", deviceId: "x" }));
  await events.emit("rooms.changed", {});
  expect(await admin.next()).toEqual(changed("rooms"));
  expect(admin.inbox).toEqual([]);
});

test("Redis の知らせを聞く接続が切れたら、聞き直して、WebSocket はつなぎ直してもらう", async () => {
  const api = await startInstance({ resubscribeMs: 20 });
  const offline = offlineEvents();
  const admin = await api.join(adminUser);
  const wall = await api.join(tablet);

  expect(await killRedisClient(`comu-realtime-${api.hub.instanceId}`)).toBe(1);
  expect(await admin.closed).toBe(HUB_CLOSE.resync);
  expect(await wall.closed).toBe(HUB_CLOSE.resync);
  await until(() => offline.length === 1, "device.offline が知らされる");

  // 聞き直せているので、つなぎ直した相手には、また届く
  const back = await api.connect(adminUser);
  expect(await back.next()).toEqual({ type: "hello", onlineDeviceIds: [] });
  await events.emit("rooms.changed", {});
  expect(await back.next()).toEqual(changed("rooms"));
});
