// フェーズ 3 の受け入れ試験。本物のサーバーと本物の LiveKit を相手に、app.ts を通して、
// 「かける → 呼び出しが届く → 出る → 切る」が、関わる画面の全部へ届くことを確かめる。
// 映像・音声そのものは、画面を通した試験（apps/web/e2e/calls.spec.ts）で確かめる。
// 細かい場合分けは、calls モジュールの試験にある。
import { expect, test } from "bun:test";
import {
  type Call,
  callResponseSchema,
  currentCallResponseSchema,
  errorResponseSchema,
  joinCallResponseSchema,
  meResponseSchema,
  ongoingCallsResponseSchema,
} from "@comu/shared";
import { RoomServiceClient } from "livekit-server-sdk";
import { connect, createRoom, login, pairTablet, send, useServer } from "../test/acceptance";
import { app } from "./app";
import { env } from "./platform/env";

useServer();

const livekit = new RoomServiceClient(env.LIVEKIT_URL, env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);

type Client = Awaited<ReturnType<typeof connect>>;

/** 次に届く通話の知らせ（在席や一覧の知らせは読み飛ばす）。 */
async function nextCall(client: Client): Promise<Call> {
  for (;;) {
    const message = await client.next();
    if (message.type === "call") return message.call;
  }
}

async function currentCall(headers: Record<string, string>): Promise<Call | null> {
  const res = await app.request("/api/calls/current", { headers });
  expect(res.status).toBe(200);
  return currentCallResponseSchema.parse(await res.json()).call;
}

/** 管理者・部屋 2 つ・タブレット 2 台を用意して、全員を WebSocket でつなぐ。 */
async function home() {
  const cookie = await login("admin");
  const living = await createRoom(cookie, "リビング");
  const bedroom = await createRoom(cookie, "寝室");
  const wall = await pairTablet(cookie, living.id, "リビングのタブレット");
  const bedside = await pairTablet(cookie, bedroom.id, "寝室のタブレット");
  const adminSocket = await connect({ cookie });
  const wallSocket = await connect(wall.headers);
  const bedsideSocket = await connect(bedside.headers);
  // hello は、在席に入った後で届く。かける前に、全員がつながり終わるのを待つ
  for (const socket of [adminSocket, wallSocket, bedsideSocket]) {
    expect((await socket.next()).type).toBe("hello");
  }
  return { cookie, living, bedroom, wall, bedside, adminSocket, wallSocket, bedsideSocket };
}

test("利用者が部屋にかけ、タブレットが出て、切ると、両方に終わりが届く。LiveKit の部屋も残らない", async () => {
  const { cookie, living, wall, adminSocket, wallSocket, bedsideSocket } = await home();

  const started = await send(
    "POST",
    "/api/calls",
    { cookie },
    { kind: "call", target: { type: "rooms", roomIds: [living.id] } },
  );
  expect(started.status).toBe(201);
  const { call, media } = joinCallResponseSchema.parse(await started.json());
  expect(call).toMatchObject({ kind: "call", status: "ringing", endReason: null });
  expect(call.participants).toHaveLength(2);
  expect(call.participants).toContainEqual(
    expect.objectContaining({ role: "caller", deviceId: null, state: "joined" }),
  );
  expect(call.participants).toContainEqual(
    expect.objectContaining({
      role: "callee",
      deviceId: wall.device.id,
      userId: null,
      name: "リビングのタブレット",
      roomId: living.id,
      roomName: "リビング",
      state: "ringing",
      autoJoin: false,
    }),
  );
  expect(media).toMatchObject({ url: env.LIVEKIT_PUBLIC_URL, canPublish: true });

  // 呼び出しは、かけた利用者と、宛先のタブレットに届く
  expect(await nextCall(wallSocket)).toEqual(call);
  expect(await nextCall(adminSocket)).toEqual(call);
  expect(await currentCall(wall.headers)).toEqual(call);

  const answered = await send("POST", `/api/calls/${call.id}/answer`, wall.headers);
  expect(answered.status).toBe(200);
  const joined = joinCallResponseSchema.parse(await answered.json());
  expect(joined.call.status).toBe("active");
  expect(joined.media.token).not.toBe(media.token);
  expect((await nextCall(adminSocket)).status).toBe("active");
  expect((await nextCall(wallSocket)).status).toBe("active");

  // 同じ呼び出しに、2 度は出られない
  const twice = await send("POST", `/api/calls/${call.id}/answer`, wall.headers);
  expect(twice.status).toBe(409);
  expect(errorResponseSchema.parse(await twice.json()).error.code).toBe("not_ringing");

  const left = await send("POST", `/api/calls/${call.id}/leave`, wall.headers);
  expect(left.status).toBe(200);
  expect(callResponseSchema.parse(await left.json()).call).toMatchObject({
    status: "ended",
    endReason: "hung_up",
  });
  for (const socket of [adminSocket, wallSocket]) {
    expect(await nextCall(socket)).toMatchObject({ id: call.id, status: "ended" });
  }
  expect(await currentCall({ cookie })).toBeNull();
  expect(await currentCall(wall.headers)).toBeNull();
  expect(await livekit.listRooms([call.id])).toEqual([]);

  // 宛先でなかったタブレットには、何も届いていない
  expect(bedsideSocket.inbox.filter((message) => message.type === "call")).toEqual([]);
});

test("始まっている通話は、家じゅうの画面に見え、呼ばれていないタブレットも途中から入れる", async () => {
  const { cookie, living, wall, bedside, adminSocket, wallSocket, bedsideSocket } = await home();
  const ongoing = async (headers: Record<string, string>) => {
    const res = await app.request("/api/calls/ongoing", { headers });
    expect(res.status).toBe(200);
    return ongoingCallsResponseSchema.parse(await res.json()).calls;
  };
  /** 「続いている通話が変わった」の知らせが、届いている数。 */
  const changes = (socket: Client) =>
    socket.inbox.filter((message) => message.type === "changed" && message.topic === "calls")
      .length;
  expect(await ongoing(bedside.headers)).toEqual([]);

  const started = await send(
    "POST",
    "/api/calls",
    { cookie },
    { kind: "call", target: { type: "rooms", roomIds: [living.id] } },
  );
  const { call } = joinCallResponseSchema.parse(await started.json());
  await nextCall(wallSocket);
  await send("POST", `/api/calls/${call.id}/answer`, wall.headers);
  expect((await nextCall(wallSocket)).status).toBe("active");
  expect((await nextCall(adminSocket)).status).toBe("ringing");
  expect((await nextCall(adminSocket)).status).toBe("active");

  // 通話にいない寝室のタブレットにも、「変わった」が届き、誰と誰がつないでいるかを読める
  for (const deadline = Date.now() + 2000; changes(bedsideSocket) < 2; await Bun.sleep(5)) {
    if (Date.now() > deadline) throw new Error("「続いている通話が変わった」が届かない");
  }
  const seen = await ongoing(bedside.headers);
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatchObject({ id: call.id, kind: "call", status: "active" });
  expect(seen[0]?.participants.map((p) => [p.name, p.state])).toEqual([
    ["管理者（試験用）", "joined"],
    ["リビングのタブレット", "joined"],
  ]);
  // ログインしていなければ、読めない
  expect((await app.request("/api/calls/ongoing")).status).toBe(401);

  // 寝室のタブレットが、途中から入る。前からいる 2 つの画面にも届く
  const joined = await send("POST", `/api/calls/${call.id}/join`, bedside.headers);
  expect(joined.status).toBe(200);
  const mine = joinCallResponseSchema.parse(await joined.json());
  expect(mine.media).toMatchObject({ url: env.LIVEKIT_PUBLIC_URL, canPublish: true });
  expect(mine.call.participants).toContainEqual(
    expect.objectContaining({
      role: "callee",
      deviceId: bedside.device.id,
      name: "寝室のタブレット",
      roomName: "寝室",
      state: "joined",
    }),
  );
  for (const socket of [adminSocket, wallSocket, bedsideSocket]) {
    expect(await nextCall(socket)).toEqual(mine.call);
  }
  expect(await currentCall(bedside.headers)).toEqual(mine.call);

  // かけた人が切っても、2 台で続く。もう 1 台が切ると、終わって、一覧からも消える
  await send("POST", `/api/calls/${call.id}/leave`, { cookie });
  expect((await nextCall(bedsideSocket)).status).toBe("active");
  await send("POST", `/api/calls/${call.id}/leave`, bedside.headers);
  expect(await nextCall(bedsideSocket)).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(await ongoing({ cookie })).toEqual([]);
  expect(await livekit.listRooms([call.id])).toEqual([]);
});

test("タブレットが、画面を開いている人にかける: その人の全部の画面が鳴り、1 つで出ると通話が始まる", async () => {
  const { wall, wallSocket, adminSocket, bedsideSocket } = await home();
  const memberCookie = await login("member");
  const me = await app.request("/api/me", { headers: { cookie: memberCookie } });
  const principal = meResponseSchema.parse(await me.json()).principal;
  if (principal?.kind !== "user") throw new Error("利用者としてログインしていない");
  const target = { type: "user", userId: principal.userId };

  // 画面を開いていない人には、かけられない
  const tooEarly = await send("POST", "/api/calls", wall.headers, { kind: "call", target });
  expect(tooEarly.status).toBe(409);
  expect(errorResponseSchema.parse(await tooEarly.json()).error.code).toBe("nobody_reachable");

  // 家族が、スマホとパソコンで画面を開く
  const phone = await connect({ cookie: memberCookie });
  const pc = await connect({ cookie: memberCookie });
  for (const socket of [phone, pc]) expect((await socket.next()).type).toBe("hello");

  const started = await send("POST", "/api/calls", wall.headers, { kind: "call", target });
  expect(started.status).toBe(201);
  const { call } = joinCallResponseSchema.parse(await started.json());
  expect(call.participants).toContainEqual(
    expect.objectContaining({
      role: "callee",
      deviceId: null,
      userId: principal.userId,
      name: principal.name,
      roomName: null,
      state: "ringing",
      autoJoin: false,
    }),
  );
  // 呼び出しは、その人の画面の全部に届く
  expect(await nextCall(phone)).toEqual(call);
  expect(await nextCall(pc)).toEqual(call);
  expect(await nextCall(wallSocket)).toEqual(call);
  expect(await currentCall({ cookie: memberCookie })).toEqual(call);

  // スマホで出る。もう 1 つの画面にも「出た」が届く（鳴りやむ）。2 度は出られない
  const answered = await send("POST", `/api/calls/${call.id}/answer`, { cookie: memberCookie });
  expect(answered.status).toBe(200);
  expect(joinCallResponseSchema.parse(await answered.json()).media.canPublish).toBe(true);
  for (const socket of [phone, pc, wallSocket]) {
    expect(await nextCall(socket)).toMatchObject({ id: call.id, status: "active" });
  }
  const twice = await send("POST", `/api/calls/${call.id}/answer`, { cookie: memberCookie });
  expect(twice.status).toBe(409);

  const left = await send("POST", `/api/calls/${call.id}/leave`, wall.headers);
  expect(left.status).toBe(200);
  for (const socket of [phone, pc, wallSocket]) {
    expect(await nextCall(socket)).toMatchObject({ id: call.id, status: "ended" });
  }
  expect(await livekit.listRooms([call.id])).toEqual([]);

  // 関係のない画面には、通話の知らせは届いていない
  for (const socket of [adminSocket, bedsideSocket]) {
    expect(socket.inbox.filter((message) => message.type === "call")).toEqual([]);
  }
});

test("タブレットが全部の端末へ放送すると、ほかのタブレットは自分で入る印が付き、送れるのはかけた側だけ", async () => {
  const { wall, bedside, adminSocket, bedsideSocket, wallSocket } = await home();

  const started = await send("POST", "/api/calls", wall.headers, {
    kind: "broadcast",
    target: { type: "all" },
  });
  expect(started.status).toBe(201);
  const { call, media } = joinCallResponseSchema.parse(await started.json());
  expect(media.canPublish).toBe(true);
  // 宛先は、かけた端末のほかの、つながっている端末だけ（利用者は呼ばれない）
  expect(call.participants.map((p) => [p.role, p.deviceId, p.autoJoin])).toEqual(
    expect.arrayContaining([
      ["caller", wall.device.id, false],
      ["callee", bedside.device.id, true],
    ]),
  );
  expect(call.participants).toHaveLength(2);
  expect(await nextCall(bedsideSocket)).toEqual(call);

  const answered = await send("POST", `/api/calls/${call.id}/answer`, bedside.headers);
  expect(joinCallResponseSchema.parse(await answered.json()).media.canPublish).toBe(false);

  // かけた側が切ると、放送は終わる
  const left = await send("POST", `/api/calls/${call.id}/leave`, wall.headers);
  expect(callResponseSchema.parse(await left.json()).call).toMatchObject({
    status: "ended",
    endReason: "hung_up",
  });
  let last = await nextCall(bedsideSocket);
  while (last.status !== "ended") last = await nextCall(bedsideSocket);
  expect(adminSocket.inbox.filter((message) => message.type === "call")).toEqual([]);
  expect((await nextCall(wallSocket)).id).toBe(call.id);
  expect(await livekit.listRooms([call.id])).toEqual([]);
});

test("つながっていない部屋にはかけられない。出ないと答えると、かけた側に届く。自動応答の端末には、その印が付く", async () => {
  const cookie = await login("admin");
  const living = await createRoom(cookie, "リビング");
  const wall = await pairTablet(cookie, living.id, "リビングのタブレット");
  const target = { type: "rooms", roomIds: [living.id] };

  // タブレットは登録してあるが、つながっていない
  const unreachable = await send("POST", "/api/calls", { cookie }, { kind: "call", target });
  expect(unreachable.status).toBe(409);
  expect(errorResponseSchema.parse(await unreachable.json()).error.code).toBe("nobody_reachable");
  expect(await currentCall({ cookie })).toBeNull();

  const adminSocket = await connect({ cookie });
  const wallSocket = await connect(wall.headers);
  await wallSocket.next(); // hello（在席に入った後で届く）

  const first = joinCallResponseSchema.parse(
    await (await send("POST", "/api/calls", { cookie }, { kind: "call", target })).json(),
  ).call;
  expect((await nextCall(wallSocket)).id).toBe(first.id);

  // 通話の途中で、もう 1 つはかけられない
  const busy = await send("POST", "/api/calls", { cookie }, { kind: "call", target });
  expect(busy.status).toBe(409);
  expect(errorResponseSchema.parse(await busy.json()).error.code).toBe("already_in_call");

  const declined = await send("POST", `/api/calls/${first.id}/decline`, wall.headers);
  expect(callResponseSchema.parse(await declined.json()).call).toMatchObject({
    status: "ended",
    endReason: "declined",
  });
  let seen = await nextCall(adminSocket);
  while (seen.status !== "ended") seen = await nextCall(adminSocket);
  expect(seen.endReason).toBe("declined");

  // 管理者が自動応答にすると、次の呼び出しには「自分で入る」印が付く
  const patched = await send(
    "PATCH",
    `/api/devices/${wall.device.id}`,
    { cookie },
    { autoAnswer: true },
  );
  expect(patched.status).toBe(200);
  const second = joinCallResponseSchema.parse(
    await (await send("POST", "/api/calls", { cookie }, { kind: "call", target })).json(),
  ).call;
  expect(second.participants.find((p) => p.role === "callee")?.autoJoin).toBe(true);

  // かけた側が、誰も出る前にやめる
  const cancelled = await send("POST", `/api/calls/${second.id}/leave`, { cookie });
  expect(callResponseSchema.parse(await cancelled.json()).call).toMatchObject({
    status: "ended",
    endReason: "cancelled",
  });
});
