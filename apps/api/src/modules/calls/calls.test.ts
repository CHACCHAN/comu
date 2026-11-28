import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import type { CallKind, StartCallRequest } from "@comu/shared";
import { adminUser, memberUser, resetDb } from "../../../test/helpers";
import { db } from "../../platform/db";
import { env } from "../../platform/env";
import { MEDIA_TOKEN_TTL_SECONDS } from "./livekit";
import type { DirectoryDevice } from "./ports";
import {
  as,
  bedroom,
  cleanup,
  createApi,
  createHome,
  DEAD_LIVEKIT,
  decodeToken,
  enterRoom,
  failure,
  kitchen,
  living,
  livingWall,
  participantOf,
  ROOM,
  roomExists,
  states,
  stored,
  UNKNOWN_ID,
  unfinishedCount,
} from "./test-support";

beforeEach(resetDb);
afterEach(cleanup);

function toDevice(target: DirectoryDevice, kind: CallKind = "call"): StartCallRequest {
  return { kind, target: { type: "device", deviceId: target.id } };
}

function toRooms(roomIds: string[], kind: CallKind = "call"): StartCallRequest {
  return { kind, target: { type: "rooms", roomIds } };
}

function toAll(kind: CallKind = "call"): StartCallRequest {
  return { kind, target: { type: "all" } };
}

function toUser(userId: string, kind: CallKind = "call"): StartCallRequest {
  return { kind, target: { type: "user", userId } };
}

/** 人（利用者）が、画面を開いている家。 */
function homeWithOnline(...users: { userId: string }[]) {
  const home = createHome();
  for (const user of users) home.onlineUsers.add(user.userId);
  return home;
}

// --- かける ---

test("送り主がいなければ 401。本文や id の形が違えば 400", async () => {
  const api = createApi();
  expect(await failure(api.request(null, "POST", "/", toAll()))).toEqual([401, "unauthenticated"]);
  expect(await failure(api.request(null, "GET", "/current"))).toEqual([401, "unauthenticated"]);
  for (const action of ["answer", "decline", "leave"]) {
    expect(await failure(api.request(null, "POST", `/${UNKNOWN_ID}/${action}`))).toEqual([
      401,
      "unauthenticated",
    ]);
    expect(await failure(api.request(as(living), "POST", `/not-a-uuid/${action}`))).toEqual([
      400,
      "invalid_request",
    ]);
  }

  const bad = [
    {},
    { kind: "watch", target: { type: "all" } },
    { kind: "call", target: { type: "device", deviceId: "x" } },
    { kind: "call", target: { type: "rooms", roomIds: [] } },
  ];
  for (const body of bad) {
    expect(await failure(api.request(as(living), "POST", "/", body))).toEqual([
      400,
      "invalid_request",
    ]);
  }
  expect(await db.call.count()).toBe(0);
});

test("端末から端末へかける: かけた側は入っていて、受ける側は呼び出されている。合図は 2 台に 1 度", async () => {
  const api = createApi();
  const { call, media } = await api.start(as(living), toDevice(bedroom));

  expect(call).toMatchObject({
    kind: "call",
    status: "ringing",
    endReason: null,
    answeredAt: null,
    endedAt: null,
  });
  expect(call.participants).toEqual([
    {
      id: expect.any(String),
      role: "caller",
      deviceId: living.id,
      userId: null,
      name: living.name,
      roomId: ROOM.living,
      roomName: "リビング",
      state: "joined",
      autoJoin: false,
    },
    {
      id: expect.any(String),
      role: "callee",
      deviceId: bedroom.id,
      userId: null,
      name: bedroom.name,
      roomId: ROOM.bedroom,
      roomName: "寝室",
      state: "ringing",
      autoJoin: false,
    },
  ]);
  // 呼び出す長さは、環境変数の秒数
  expect(Date.parse(call.ringUntil) - Date.parse(call.createdAt)).toBe(
    env.CALL_RING_SECONDS * 1000,
  );

  // トークンは、この通話の、かけた側だけのもの
  const caller = participantOf(call, living);
  expect(media).toEqual({ url: env.LIVEKIT_PUBLIC_URL, token: media.token, canPublish: true });
  const claims = await decodeToken(media.token);
  expect(claims.sub).toBe(caller.id);
  expect(claims.name).toBe(living.name);
  expect(claims.video).toEqual({
    roomJoin: true,
    room: call.id,
    canPublish: true,
    canPublishData: true,
    canSubscribe: true,
  });
  const ttl = (claims.exp ?? 0) - Date.now() / 1000;
  expect(ttl).toBeGreaterThan(MEDIA_TOKEN_TTL_SECONDS - 30);
  expect(ttl).toBeLessThanOrEqual(MEDIA_TOKEN_TTL_SECONDS);

  expect(api.home.sent).toEqual([{ deviceIds: [living.id, bedroom.id].sort(), userIds: [], call }]);
  expect(await roomExists(call.id)).toBe(true);
  expect(await api.current(as(living))).toEqual(call);
  expect(await api.current(as(bedroom))).toEqual(call);
  expect(await api.current(as(kitchen))).toBeNull();
});

test("利用者から部屋へかける: 選んだ部屋の端末の全部が宛先", async () => {
  const api = createApi();
  const { call, media } = await api.start(memberUser, toRooms([ROOM.living, ROOM.kitchen]));

  expect(participantOf(call, memberUser.userId)).toEqual({
    id: expect.any(String),
    role: "caller",
    deviceId: null,
    userId: memberUser.userId,
    name: memberUser.name,
    roomId: null,
    roomName: null,
    state: "joined",
    autoJoin: false,
  });
  expect(states(call)).toEqual({
    [memberUser.name]: "joined",
    [living.name]: "ringing",
    [livingWall.name]: "ringing",
    [kitchen.name]: "ringing",
  });
  expect((await decodeToken(media.token)).sub).toBe(participantOf(call, memberUser.userId).id);
  expect(api.home.sent).toEqual([
    {
      deviceIds: [living.id, livingWall.id, kitchen.id].sort(),
      userIds: [memberUser.userId],
      call,
    },
  ]);
  expect(await api.current(memberUser)).toEqual(call);
  expect(await api.current(adminUser)).toBeNull();
});

test("全端末へかける: 自分の端末と、つながっていない端末は入らない", async () => {
  const api = createApi();
  api.home.online.delete(kitchen.id);
  const { call } = await api.start(as(living), toAll());
  expect(states(call)).toEqual({
    [living.name]: "joined",
    [livingWall.name]: "ringing",
    [bedroom.name]: "ringing",
  });
});

// --- 人（ログインして、画面を開いている利用者）にかける ---

test("端末から人へかける: その人が呼び出され、合図は、端末と、その人の画面の全部に届く", async () => {
  const api = createApi({}, homeWithOnline(memberUser));
  const { call } = await api.start(as(living), toUser(memberUser.userId));

  expect(call.kind).toBe("call");
  expect(call.status).toBe("ringing");
  expect(participantOf(call, memberUser.userId)).toEqual({
    id: expect.any(String),
    role: "callee",
    deviceId: null,
    userId: memberUser.userId,
    name: memberUser.name,
    roomId: null,
    roomName: null,
    state: "ringing",
    // 人は、必ず自分で出る
    autoJoin: false,
  });
  expect(states(call)).toEqual({ [living.name]: "joined", [memberUser.name]: "ringing" });
  // 合図の宛先は、利用者の id。その人が開いている画面（スマホ・パソコン）の全部に届く（realtime の仕事）
  expect(api.home.sent).toEqual([{ deviceIds: [living.id], userIds: [memberUser.userId], call }]);
  expect(await api.current(memberUser)).toEqual(call);
  expect(await api.current(adminUser)).toBeNull();
});

test("人が出ると通話が始まり、その人のトークンで LiveKit の部屋に入れる。切ると終わる", async () => {
  const api = createApi({}, homeWithOnline(memberUser));
  const { call } = await api.start(as(living), toUser(memberUser.userId));

  const answered = await api.answer(memberUser, call.id);
  expect(answered.call.status).toBe("active");
  expect(states(answered.call)).toEqual({ [living.name]: "joined", [memberUser.name]: "joined" });
  expect(answered.media.canPublish).toBe(true);
  const me = participantOf(answered.call, memberUser.userId);
  const seen = await enterRoom(call.id, answered.media.token);
  expect(seen).toMatchObject({ identity: me.id, name: memberUser.name, canPublish: true });

  // 同じ人の、もう 1 つの画面が「出る」を押しても、2 度は出られない
  expect(await failure(api.request(memberUser, "POST", `/${call.id}/answer`))).toEqual([
    409,
    "not_ringing",
  ]);

  const ended = await api.leave(memberUser, call.id);
  expect(ended.status).toBe("ended");
  expect(ended.endReason).toBe("hung_up");
  expect(await api.current(memberUser)).toBeNull();
  expect(await unfinishedCount(living)).toBe(0);
});

test("利用者から利用者へかける。断ると declined で終わる", async () => {
  const api = createApi({}, homeWithOnline(adminUser, memberUser));
  const { call } = await api.start(adminUser, toUser(memberUser.userId));
  expect(states(call)).toEqual({ [adminUser.name]: "joined", [memberUser.name]: "ringing" });
  expect(api.home.sent.at(-1)).toEqual({
    deviceIds: [],
    userIds: [adminUser.userId, memberUser.userId].sort(),
    call,
  });

  const declined = await api.decline(memberUser, call.id);
  expect(declined.status).toBe("ended");
  expect(declined.endReason).toBe("declined");
  expect(states(declined)).toEqual({ [adminUser.name]: "left", [memberUser.name]: "declined" });
});

test("人が出ないまま期限が過ぎると no_answer で終わる", async () => {
  const api = createApi({ ringMs: 1 }, homeWithOnline(memberUser));
  const { call } = await api.start(as(living), toUser(memberUser.userId));
  await Bun.sleep(5);
  await api.calls.tick();
  const row = await stored(call.id);
  expect(row.status).toBe("ended");
  expect(row.endReason).toBe("no_answer");
  expect(row.participants.find((p) => p.userId === memberUser.userId)?.state).toBe("missed");
});

test("画面を開いていない人・自分自身には、かけられない（409 nobody_reachable）。知らない人は 404", async () => {
  const home = homeWithOnline(adminUser);
  const api = createApi({}, home);
  // 家族は、画面を開いていない
  expect(await failure(api.request(as(living), "POST", "/", toUser(memberUser.userId)))).toEqual([
    409,
    "nobody_reachable",
  ]);
  // 自分自身
  expect(await failure(api.request(adminUser, "POST", "/", toUser(adminUser.userId)))).toEqual([
    409,
    "nobody_reachable",
  ]);
  expect(await failure(api.request(as(living), "POST", "/", toUser(UNKNOWN_ID)))).toEqual([
    404,
    "target_not_found",
  ]);
  expect(await db.call.count()).toBe(0);
});

test("人への放送は 400。部屋・全端末への通話や放送に、人は入らない", async () => {
  const api = createApi({}, homeWithOnline(adminUser, memberUser));
  expect(
    await failure(api.request(as(living), "POST", "/", toUser(memberUser.userId, "broadcast"))),
  ).toEqual([400, "invalid_request"]);
  expect(await db.call.count()).toBe(0);

  const { call } = await api.start(as(living), toAll("broadcast"));
  expect(call.participants.every((p) => p.userId === null)).toBe(true);
});

test("通話の中にいる人には、かけられない。呼び出されている人は、自分からもかけられない", async () => {
  const api = createApi({}, homeWithOnline(adminUser, memberUser));
  // 家族は、台所を呼び出している（かけた側として、通話の中）
  await api.start(memberUser, toDevice(kitchen));
  expect(await failure(api.request(as(living), "POST", "/", toUser(memberUser.userId)))).toEqual([
    409,
    "nobody_reachable",
  ]);

  // 管理者は、リビングから呼び出されている
  const { call } = await api.start(as(living), toUser(adminUser.userId));
  expect(await failure(api.request(adminUser, "POST", "/", toDevice(bedroom)))).toEqual([
    409,
    "already_in_call",
  ]);
  // 断れば、またかけられる
  await api.decline(adminUser, call.id);
  await api.start(adminUser, toDevice(bedroom));
});

test("同時に同じ人へかけても、その人が入る通話は 1 つだけ", async () => {
  const api = createApi({}, homeWithOnline(memberUser));
  const results = await Promise.all(
    [living, bedroom, kitchen].map((from) =>
      api.request(as(from), "POST", "/", toUser(memberUser.userId)),
    ),
  );
  expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
  expect(
    await db.callParticipant.count({
      where: { userId: memberUser.userId, state: "ringing", call: { status: { not: "ended" } } },
    }),
  ).toBe(1);
});

test("知らない端末・知らない部屋が宛先なら 404 target_not_found。通話は作らない", async () => {
  const api = createApi();
  const requests: StartCallRequest[] = [
    toDevice({ ...bedroom, id: UNKNOWN_ID }),
    toRooms([UNKNOWN_ID]),
    // 知っている部屋に、知らない部屋が 1 つ混ざっていても
    toRooms([ROOM.bedroom, UNKNOWN_ID]),
  ];
  for (const request of requests) {
    expect(await failure(api.request(as(living), "POST", "/", request))).toEqual([
      404,
      "target_not_found",
    ]);
  }
  expect(await db.call.count()).toBe(0);
  expect(api.home.sent).toEqual([]);
});

test("つながる相手がいなければ 409 nobody_reachable。通話も、LiveKit の部屋も作らない", async () => {
  const api = createApi();
  api.home.online.delete(bedroom.id);
  // つながっていない
  expect(await failure(api.request(as(living), "POST", "/", toDevice(bedroom)))).toEqual([
    409,
    "nobody_reachable",
  ]);
  expect(await failure(api.request(memberUser, "POST", "/", toRooms([ROOM.bedroom])))).toEqual([
    409,
    "nobody_reachable",
  ]);
  // 自分の端末だけ
  expect(await failure(api.request(as(kitchen), "POST", "/", toDevice(kitchen)))).toEqual([
    409,
    "nobody_reachable",
  ]);
  expect(await failure(api.request(as(kitchen), "POST", "/", toRooms([ROOM.kitchen])))).toEqual([
    409,
    "nobody_reachable",
  ]);
  // 1 台だけの家から、全端末へ
  const alone = createApi({}, createHome([living]));
  expect(await failure(alone.request(as(living), "POST", "/", toAll()))).toEqual([
    409,
    "nobody_reachable",
  ]);

  expect(await db.call.count()).toBe(0);
  expect(api.home.sent).toEqual([]);
  expect(alone.home.sent).toEqual([]);
});

test("通話の中にいる端末は宛先から外す。通話の中にいる送り主は 409 already_in_call", async () => {
  const api = createApi();
  // リビング（入っている）→ 寝室（呼び出されている）
  const first = await api.start(as(living), toDevice(bedroom));

  // どちらも、ほかの通話の宛先にはならない
  for (const busy of [living, bedroom]) {
    expect(await failure(api.request(as(kitchen), "POST", "/", toDevice(busy)))).toEqual([
      409,
      "nobody_reachable",
    ]);
  }
  // どちらも、新しくはかけられない（かけた側も、呼び出されている側も）
  for (const busy of [living, bedroom]) {
    expect(await failure(api.request(as(busy), "POST", "/", toDevice(kitchen)))).toEqual([
      409,
      "already_in_call",
    ]);
  }
  expect(await db.call.count()).toBe(1);

  // 全端末へかけると、空いている端末だけが呼び出される
  const second = await api.start(memberUser, toAll());
  expect(states(second.call)).toEqual({
    [memberUser.name]: "joined",
    [livingWall.name]: "ringing",
    [kitchen.name]: "ringing",
  });
  // 利用者も、通話の中にいる間は、もう 1 つはかけられない。別の利用者は、かけられる（相手がいれば）
  expect(await failure(api.request(memberUser, "POST", "/", toDevice(kitchen)))).toEqual([
    409,
    "already_in_call",
  ]);
  expect(await failure(api.request(adminUser, "POST", "/", toAll()))).toEqual([
    409,
    "nobody_reachable",
  ]);

  // 通話が終われば、また宛先になる
  await api.leave(as(living), first.call.id);
  const third = await api.start(adminUser, toDevice(bedroom));
  expect(states(third.call)).toEqual({ [adminUser.name]: "joined", [bedroom.name]: "ringing" });
});

test("自動で入る印: 通話は自動応答の端末だけ、放送は全部の端末に付く", async () => {
  const home = createHome([living, bedroom, { ...kitchen, autoAnswer: true }]);
  const api = createApi({}, home);

  const call = await api.start(as(living), toAll("call"));
  expect(participantOf(call.call, living).autoJoin).toBe(false);
  expect(participantOf(call.call, bedroom).autoJoin).toBe(false);
  expect(participantOf(call.call, kitchen).autoJoin).toBe(true);
  await api.leave(as(living), call.call.id);

  const broadcast = await api.start(as(living), toAll("broadcast"));
  expect(broadcast.call.kind).toBe("broadcast");
  expect(participantOf(broadcast.call, living).autoJoin).toBe(false);
  expect(participantOf(broadcast.call, bedroom).autoJoin).toBe(true);
  expect(participantOf(broadcast.call, kitchen).autoJoin).toBe(true);
});

test("LiveKit が動いていなければ 503 media_unavailable。通話は failed で終わり、端末は空く", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    const api = createApi({ livekit: DEAD_LIVEKIT });
    expect(await failure(api.request(as(living), "POST", "/", toDevice(bedroom)))).toEqual([
      503,
      "media_unavailable",
    ]);

    const row = await db.call.findFirstOrThrow({ include: { participants: true } });
    expect(row).toMatchObject({ status: "ended", endReason: "failed" });
    expect(row.endedAt).not.toBeNull();
    expect(row.participants.map((p) => p.state).sort()).toEqual(["left", "missed"]);
    // 呼び出しは届かず、終わったことだけが 1 度届く
    expect(api.home.sent).toHaveLength(1);
    expect(api.home.sent[0]).toMatchObject({
      deviceIds: [living.id, bedroom.id].sort(),
      call: { id: row.id, status: "ended", endReason: "failed" },
    });
    expect(await api.current(as(living))).toBeNull();
    expect(await unfinishedCount(bedroom)).toBe(0);
    expect(log).toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

// --- 出る・出ない・切る ---

test("出る: 通話が始まり、出た端末だけのトークンが返る。呼び出されていなければ 409、関係なければ 404", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));

  // 通話にいない端末・知らない通話
  for (const action of ["answer", "decline", "leave"]) {
    expect(await failure(api.request(as(kitchen), "POST", `/${call.id}/${action}`))).toEqual([
      404,
      "call_not_found",
    ]);
    expect(await failure(api.request(as(bedroom), "POST", `/${UNKNOWN_ID}/${action}`))).toEqual([
      404,
      "call_not_found",
    ]);
  }
  // かけた側は、呼び出されていない
  for (const action of ["answer", "decline"]) {
    expect(await failure(api.request(as(living), "POST", `/${call.id}/${action}`))).toEqual([
      409,
      "not_ringing",
    ]);
  }
  expect(api.home.sent).toHaveLength(1);

  const answered = await api.answer(as(bedroom), call.id);
  expect(answered.call).toMatchObject({ id: call.id, status: "active", endReason: null });
  expect(answered.call.answeredAt).not.toBeNull();
  expect(states(answered.call)).toEqual({ [living.name]: "joined", [bedroom.name]: "joined" });
  expect(answered.media).toMatchObject({ url: env.LIVEKIT_PUBLIC_URL, canPublish: true });
  const claims = await decodeToken(answered.media.token);
  expect(claims.sub).toBe(participantOf(call, bedroom).id);
  expect(claims.video).toMatchObject({ room: call.id, roomJoin: true, canPublish: true });
  expect(api.home.sent).toHaveLength(2);
  expect(api.home.sent[1]).toEqual({
    deviceIds: [living.id, bedroom.id].sort(),
    userIds: [],
    call: answered.call,
  });
  expect(await api.current(as(bedroom))).toEqual(answered.call);

  // もう入っている
  for (const action of ["answer", "decline"]) {
    expect(await failure(api.request(as(bedroom), "POST", `/${call.id}/${action}`))).toEqual([
      409,
      "not_ringing",
    ]);
  }
  expect(api.home.sent).toHaveLength(2);
});

test("トークンで LiveKit の部屋に入れる。名乗りは参加者の id", async () => {
  const api = createApi();
  const { call, media } = await api.start(as(living), toDevice(bedroom));
  const answered = await api.answer(as(bedroom), call.id);

  const caller = await enterRoom(call.id, media.token);
  const callee = await enterRoom(call.id, answered.media.token);
  expect(caller).toMatchObject({
    identity: participantOf(call, living).id,
    name: living.name,
    canPublish: true,
    canSubscribe: true,
  });
  expect(callee).toMatchObject({
    identity: participantOf(call, bedroom).id,
    name: bedroom.name,
    canPublish: true,
    canSubscribe: true,
  });
});

test("1 対 1 の通話は、どちらかが切れば hung_up で終わる。残った側も出たことになり、部屋は消える", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));
  await api.answer(as(bedroom), call.id);

  const ended = await api.leave(as(bedroom), call.id);
  expect(ended).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(ended.endedAt).not.toBeNull();
  expect(states(ended)).toEqual({ [living.name]: "left", [bedroom.name]: "left" });
  expect(api.home.sent).toHaveLength(3);
  expect(api.home.sent[2]).toEqual({
    deviceIds: [living.id, bedroom.id].sort(),
    userIds: [],
    call: ended,
  });
  expect(await roomExists(call.id)).toBe(false);
  expect(await api.current(as(living))).toBeNull();
  expect(await api.current(as(bedroom))).toBeNull();

  // 終わった通話: 切るのは何度でもよい（何も変わらず、合図も出ない）。出る・出ないは 409
  expect(await api.leave(as(bedroom), call.id)).toEqual(ended);
  expect(await api.leave(as(living), call.id)).toEqual(ended);
  for (const action of ["answer", "decline"]) {
    expect(await failure(api.request(as(bedroom), "POST", `/${call.id}/${action}`))).toEqual([
      409,
      "call_ended",
    ]);
  }
  expect(api.home.sent).toHaveLength(3);
  const row = await stored(call.id);
  expect(row.participants.every((p) => p.leftAt !== null && p.joinedAt !== null)).toBe(true);
});

test("誰も出る前に、かけた側がやめると cancelled。呼び出されていた端末は missed", async () => {
  const api = createApi();
  const { call } = await api.start(memberUser, toRooms([ROOM.living]));

  const ended = await api.leave(memberUser, call.id);
  expect(ended).toMatchObject({ status: "ended", endReason: "cancelled", answeredAt: null });
  expect(states(ended)).toEqual({
    [memberUser.name]: "left",
    [living.name]: "missed",
    [livingWall.name]: "missed",
  });
  expect(api.home.sent).toHaveLength(2);
  expect(api.home.sent[1]).toEqual({
    deviceIds: [living.id, livingWall.id].sort(),
    userIds: [memberUser.userId],
    call: ended,
  });
  expect(await roomExists(call.id)).toBe(false);
  expect(await failure(api.request(as(living), "POST", `/${call.id}/answer`))).toEqual([
    409,
    "call_ended",
  ]);
});

test("出ない: 残りが呼び出されている間は続き、全部が断ると declined で終わる", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toRooms([ROOM.bedroom, ROOM.kitchen]));

  const declined = await api.decline(as(bedroom), call.id);
  expect(declined).toMatchObject({ status: "ringing", endReason: null });
  expect(states(declined)).toEqual({
    [living.name]: "joined",
    [bedroom.name]: "declined",
    [kitchen.name]: "ringing",
  });
  // 断った端末にも届く（画面を片付けられるように）
  expect(api.home.sent).toHaveLength(2);
  expect(api.home.sent[1]).toEqual({
    deviceIds: [living.id, bedroom.id, kitchen.id].sort(),
    userIds: [],
    call: declined,
  });
  expect(await api.current(as(bedroom))).toBeNull();
  expect(await api.current(as(kitchen))).toEqual(declined);
  expect(await failure(api.request(as(bedroom), "POST", `/${call.id}/decline`))).toEqual([
    409,
    "not_ringing",
  ]);
  // 断った端末は、ほかの通話の宛先になれる
  expect(await unfinishedCount(bedroom)).toBe(0);

  // 呼び出されている間に「切る」のは、「出ない」と同じ
  const ended = await api.leave(as(kitchen), call.id);
  expect(ended).toMatchObject({ status: "ended", endReason: "declined", answeredAt: null });
  expect(states(ended)).toEqual({
    [living.name]: "left",
    [bedroom.name]: "declined",
    [kitchen.name]: "declined",
  });
  expect(api.home.sent).toHaveLength(3);
  expect(api.home.sent[2]?.call).toEqual(ended);
  expect(await roomExists(call.id)).toBe(false);
});

test("何台もの通話: かけた側が切っても 2 台残れば続く。呼び出し中の相手がいる間は 1 台でも待つ", async () => {
  const api = createApi();
  const { call, media } = await api.start(as(living), toAll());
  const caller = await enterRoom(call.id, media.token);
  await api.answer(as(bedroom), call.id);
  await api.answer(as(kitchen), call.id);

  // かけた側が切る: 寝室と台所で続く。かけた側は、LiveKit の部屋からも出される
  const afterCaller = await api.leave(as(living), call.id);
  expect(afterCaller).toMatchObject({ status: "active", endReason: null });
  expect(states(afterCaller)).toEqual({
    [living.name]: "left",
    [livingWall.name]: "ringing",
    [bedroom.name]: "joined",
    [kitchen.name]: "joined",
  });
  await caller.leave();
  expect(await roomExists(call.id)).toBe(true);
  // 切った端末は、すぐ次の通話に使える
  expect(await api.current(as(living))).toBeNull();
  expect(await unfinishedCount(living)).toBe(0);

  // 1 台になっても、リビングの壁をまだ呼び出している
  const afterBedroom = await api.leave(as(bedroom), call.id);
  expect(afterBedroom.status).toBe("active");
  expect(states(afterBedroom)).toMatchObject({
    [livingWall.name]: "ringing",
    [bedroom.name]: "left",
    [kitchen.name]: "joined",
  });

  // その相手も断ると、終わる
  const ended = await api.decline(as(livingWall), call.id);
  expect(ended).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(states(ended)).toEqual({
    [living.name]: "left",
    [livingWall.name]: "declined",
    [bedroom.name]: "left",
    [kitchen.name]: "left",
  });
  expect(await roomExists(call.id)).toBe(false);
  // かけた・2 台が出た・3 回の変更。どれも 4 台の全部に届く
  expect(api.home.sent).toHaveLength(6);
  for (const sent of api.home.sent) {
    expect(sent.deviceIds).toEqual([living.id, livingWall.id, bedroom.id, kitchen.id].sort());
  }
});

test("放送: 送れるのは、かけた側だけ。受ける側が出ても続き、かけた側が切ると終わる", async () => {
  const api = createApi();
  const { call, media } = await api.start(
    as(living),
    toRooms([ROOM.bedroom, ROOM.kitchen], "broadcast"),
  );
  expect(media.canPublish).toBe(true);

  const listener = await api.answer(as(bedroom), call.id);
  expect(listener.call.status).toBe("active");
  expect(listener.media.canPublish).toBe(false);
  expect((await decodeToken(listener.media.token)).video).toEqual({
    roomJoin: true,
    room: call.id,
    canPublish: false,
    canPublishData: false,
    canSubscribe: true,
  });
  // LiveKit から見ても、そうなっている
  expect(await enterRoom(call.id, media.token)).toMatchObject({ canPublish: true });
  expect(await enterRoom(call.id, listener.media.token)).toMatchObject({
    identity: participantOf(call, bedroom).id,
    canPublish: false,
    canSubscribe: true,
  });
  await api.answer(as(kitchen), call.id);

  // 受ける側が 1 台出ても、続く
  expect(await api.leave(as(bedroom), call.id)).toMatchObject({ status: "active" });

  const ended = await api.leave(as(living), call.id);
  expect(ended).toMatchObject({ kind: "broadcast", status: "ended", endReason: "hung_up" });
  expect(states(ended)).toEqual({
    [living.name]: "left",
    [bedroom.name]: "left",
    [kitchen.name]: "left",
  });
  expect(await roomExists(call.id)).toBe(false);
});

test("放送: 受ける側が何台残っていても、かけた側が切れば終わる。聞く側が全部出ても終わる", async () => {
  const api = createApi();
  const first = await api.start(as(living), toAll("broadcast"));
  await api.answer(as(bedroom), first.call.id);
  await api.answer(as(kitchen), first.call.id);
  expect(await api.leave(as(living), first.call.id)).toMatchObject({
    status: "ended",
    endReason: "hung_up",
  });

  const second = await api.start(as(living), toDevice(bedroom, "broadcast"));
  await api.answer(as(bedroom), second.call.id);
  expect(await api.leave(as(bedroom), second.call.id)).toMatchObject({
    status: "ended",
    endReason: "hung_up",
  });
});

// --- 途中から入る・家の中で続いている通話 ---

/** リビングと寝室の、始まっている通話。 */
async function activeCall(api: ReturnType<typeof createApi>) {
  const { call } = await api.start(as(living), toDevice(bedroom));
  await api.answer(as(bedroom), call.id);
  return call;
}

/** その端末（人）の行の状態を、足された順に。 */
function rowsOf(
  call: {
    participants: { deviceId: string | null; userId: string | null; id: string; state: string }[];
  },
  who: DirectoryDevice | string,
) {
  return call.participants
    .filter((p) => (typeof who === "string" ? p.userId === who : p.deviceId === who.id))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((p) => p.state);
}

test("途中から入る: 始まっている通話に、呼ばれていない端末が入る。行が足され、合図は全員に届き、部屋に入れる", async () => {
  const api = createApi();
  const call = await activeCall(api);

  const joined = await api.join(as(kitchen), call.id);
  expect(joined.call.status).toBe("active");
  expect(participantOf(joined.call, kitchen)).toEqual({
    id: expect.any(String),
    // かけた側のほかは、全部 callee
    role: "callee",
    deviceId: kitchen.id,
    userId: null,
    name: kitchen.name,
    roomId: kitchen.roomId,
    roomName: kitchen.roomName,
    state: "joined",
    autoJoin: false,
  });
  expect(states(joined.call)).toEqual({
    [living.name]: "joined",
    [bedroom.name]: "joined",
    [kitchen.name]: "joined",
  });
  // 入ったことは、前からいる 2 台にも届く
  expect(api.home.sent.at(-1)).toEqual({
    deviceIds: [living.id, bedroom.id, kitchen.id].sort(),
    userIds: [],
    call: joined.call,
  });
  expect(joined.media.canPublish).toBe(true);
  const seen = await enterRoom(call.id, joined.media.token);
  expect(seen).toMatchObject({
    identity: participantOf(joined.call, kitchen).id,
    name: kitchen.name,
    canPublish: true,
  });
  expect(await api.current(as(kitchen))).toEqual(joined.call);

  // 3 台いるので、1 台が切っても続く。もう 1 台が切ると、終わる
  expect((await api.leave(as(living), call.id)).status).toBe("active");
  const ended = await api.leave(as(kitchen), call.id);
  expect(ended).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(await unfinishedCount(kitchen)).toBe(0);
});

test("途中から入る: 人（利用者）も入れる。合図は、その人の画面にも届く", async () => {
  const api = createApi();
  const call = await activeCall(api);

  const joined = await api.join(memberUser, call.id);
  expect(participantOf(joined.call, memberUser.userId)).toMatchObject({
    role: "callee",
    deviceId: null,
    name: memberUser.name,
    roomName: null,
    state: "joined",
  });
  expect(api.home.sent.at(-1)).toEqual({
    deviceIds: [living.id, bedroom.id].sort(),
    userIds: [memberUser.userId],
    call: joined.call,
  });
  // ほかの人には、入っている通話は無い
  expect(await api.current(adminUser)).toBeNull();
});

test("途中から入る: 出なかった・切った端末が、入り直せる。前の行はそのままで、新しい行が足される", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toRooms([ROOM.bedroom, ROOM.kitchen]));
  await api.answer(as(bedroom), call.id);
  await api.decline(as(kitchen), call.id);

  // 断った台所が、後から入る
  const back = await api.join(as(kitchen), call.id);
  expect(rowsOf(back.call, kitchen)).toEqual(["declined", "joined"]);
  expect(await api.current(as(kitchen))).toEqual(back.call);
  // もう入っているので、2 度は入れない
  expect(await failure(api.request(as(kitchen), "POST", `/${call.id}/join`))).toEqual([
    409,
    "already_in_call",
  ]);

  // 切るのは、いまの行（前の行は、変わらない）
  const left = await api.leave(as(kitchen), call.id);
  expect(rowsOf(left, kitchen)).toEqual(["declined", "left"]);
  expect(left.status).toBe("active");
  expect(await api.current(as(kitchen))).toBeNull();

  // 切った後で、もう 1 度入る
  const again = await api.join(as(kitchen), call.id);
  expect(rowsOf(again.call, kitchen)).toEqual(["declined", "left", "joined"]);
  const token = await decodeToken(again.media.token);
  // トークンの名乗りは、新しい行（いまの自分）
  const live = again.call.participants.find(
    (p) => p.deviceId === kitchen.id && p.state === "joined",
  );
  expect(token.sub).toBe(live?.id ?? "");
  expect(again.call.participants.filter((p) => p.state === "joined")).toHaveLength(3);
});

test("途中から入る: まだ呼び出されている相手が呼ぶと、「出る」と同じ", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toRooms([ROOM.bedroom, ROOM.kitchen]));

  const joined = await api.join(as(kitchen), call.id);
  expect(joined.call.status).toBe("active");
  expect(rowsOf(joined.call, kitchen)).toEqual(["joined"]);
  expect(states(joined.call)).toMatchObject({ [bedroom.name]: "ringing" });
});

test("途中から入れない時: まだ誰も出ていない通話・放送（409 not_joinable）、終わった通話（409）、無い通話（404）", async () => {
  const api = createApi();
  expect(await failure(api.request(null, "POST", `/${UNKNOWN_ID}/join`))).toEqual([
    401,
    "unauthenticated",
  ]);
  expect(await failure(api.request(as(kitchen), "POST", `/${UNKNOWN_ID}/join`))).toEqual([
    404,
    "call_not_found",
  ]);
  expect(await failure(api.request(as(kitchen), "POST", "/x/join"))).toEqual([
    400,
    "invalid_request",
  ]);

  // まだ誰も出ていない
  const ringing = await api.start(as(living), toDevice(bedroom));
  expect(await failure(api.request(as(kitchen), "POST", `/${ringing.call.id}/join`))).toEqual([
    409,
    "not_joinable",
  ]);
  // かけた本人は、もう入っている
  expect(await failure(api.request(as(living), "POST", `/${ringing.call.id}/join`))).toEqual([
    409,
    "already_in_call",
  ]);
  await api.leave(as(living), ringing.call.id);
  expect(await failure(api.request(as(kitchen), "POST", `/${ringing.call.id}/join`))).toEqual([
    409,
    "call_ended",
  ]);

  // 放送は、流れていても、途中からは入れない
  const broadcast = await api.start(as(living), toDevice(bedroom, "broadcast"));
  await api.answer(as(bedroom), broadcast.call.id);
  expect(await failure(api.request(as(kitchen), "POST", `/${broadcast.call.id}/join`))).toEqual([
    409,
    "not_joinable",
  ]);
  expect(await unfinishedCount(kitchen)).toBe(0);
  expect((await stored(broadcast.call.id)).participants).toHaveLength(2);
});

test("ほかの通話の中にいる端末・人は、途中から入れない（409 already_in_call）", async () => {
  const api = createApi({}, homeWithOnline(memberUser));
  const first = await activeCall(api);
  // 台所は、リビングの壁と、別の通話をしている
  const second = await api.start(as(kitchen), toDevice(livingWall));
  await api.answer(as(livingWall), second.call.id);
  expect(await failure(api.request(as(kitchen), "POST", `/${first.id}/join`))).toEqual([
    409,
    "already_in_call",
  ]);

  // 呼び出されている最中の人も、ほかの通話には入れない
  await api.leave(as(livingWall), second.call.id);
  const third = await api.start(as(kitchen), toUser(memberUser.userId));
  expect(third.call.status).toBe("ringing");
  expect(await failure(api.request(memberUser, "POST", `/${first.id}/join`))).toEqual([
    409,
    "already_in_call",
  ]);
  expect((await stored(first.id)).participants).toHaveLength(2);
});

test("同時に 2 つの通話へ入ろうとしても、入るのは 1 つだけ。同じ通話へ同時に何度入っても、行は 1 つ", async () => {
  const api = createApi();
  const first = await activeCall(api);
  const second = await api.start(as(kitchen), toDevice(livingWall));
  await api.answer(as(livingWall), second.call.id);

  const both = await Promise.all([
    api.request(adminUser, "POST", `/${first.id}/join`),
    api.request(adminUser, "POST", `/${second.call.id}/join`),
  ]);
  expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
  expect(
    await db.callParticipant.count({ where: { userId: adminUser.userId, state: "joined" } }),
  ).toBe(1);

  const many = await Promise.all(
    [1, 2, 3, 4].map(() => api.request(memberUser, "POST", `/${first.id}/join`)),
  );
  expect(many.map((res) => res.status).sort()).toEqual([200, 409, 409, 409]);
  expect(await db.callParticipant.count({ where: { userId: memberUser.userId } })).toBe(1);
});

test("途中から入った端末が LiveKit の部屋に現れなければ、出たものとして扱う", async () => {
  const api = createApi({ joinGraceMs: 0 });
  const { call, media } = await api.start(as(living), toDevice(bedroom));
  const answered = await api.answer(as(bedroom), call.id);
  await enterRoom(call.id, media.token);
  await enterRoom(call.id, answered.media.token);
  await api.join(as(kitchen), call.id);

  await api.calls.tick();
  const row = await stored(call.id);
  expect(row.status).toBe("active");
  expect(row.participants.find((p) => p.deviceId === kitchen.id)?.state).toBe("left");
  expect(await unfinishedCount(kitchen)).toBe(0);
});

test("家の中で続いている通話: 呼び出し中も、始まった通話も、放送も返る。終わると消える。誰でも読める", async () => {
  const api = createApi();
  expect(await failure(api.request(null, "GET", "/ongoing"))).toEqual([401, "unauthenticated"]);
  expect(await api.ongoing(memberUser)).toEqual([]);

  const first = await activeCall(api);
  const second = await api.start(as(kitchen), toDevice(livingWall, "broadcast"));
  // 通話に入っていない人にも、端末にも、同じ物が見える（古い順）
  const seen = await api.ongoing(memberUser);
  expect(seen.map((call) => [call.id, call.kind, call.status])).toEqual([
    [first.id, "call", "active"],
    [second.call.id, "broadcast", "ringing"],
  ]);
  expect(states(seen[0] as (typeof seen)[number])).toEqual({
    [living.name]: "joined",
    [bedroom.name]: "joined",
  });
  expect(await api.ongoing(as(bedroom))).toEqual(seen);

  await api.leave(as(living), first.id);
  expect((await api.ongoing(adminUser)).map((call) => call.id)).toEqual([second.call.id]);
  await api.leave(as(kitchen), second.call.id);
  expect(await api.ongoing(adminUser)).toEqual([]);
});

test("通話が変わるたびに、「続いている通話が変わった」と知らせる（変わらなければ、知らせない）", async () => {
  const api = createApi();
  let changes = 0;
  api.bus.on("calls.changed", () => void changes++);

  const { call } = await api.start(as(living), toDevice(bedroom));
  expect(changes).toBe(1);
  await api.answer(as(bedroom), call.id);
  expect(changes).toBe(2);
  await api.join(as(kitchen), call.id);
  expect(changes).toBe(3);
  // 断られた時は、何も変わっていない
  await api.request(as(kitchen), "POST", `/${call.id}/join`);
  await api.request(as(livingWall), "POST", `/${call.id}/answer`);
  expect(changes).toBe(3);
  await api.leave(as(kitchen), call.id);
  expect(changes).toBe(4);
  await api.leave(as(living), call.id);
  expect(changes).toBe(5);
  // 終わった通話を、もう 1 度切っても、知らせない
  await api.leave(as(bedroom), call.id);
  expect(changes).toBe(5);
});

// --- 同時に来た時 ---

test("同時に同じ端末へかけても、その端末が入る通話は 1 つだけ", async () => {
  const api = createApi();
  const callers = [as(living), as(livingWall), as(kitchen), adminUser, memberUser];
  for (let round = 0; round < 3; round++) {
    const results = await Promise.all(
      callers.map((caller) => api.request(caller, "POST", "/", toDevice(bedroom))),
    );
    expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409]);
    for (const res of results.filter((r) => r.status === 409)) {
      expect(await failure(res)).toEqual([409, "nobody_reachable"]);
    }
    expect(await unfinishedCount(bedroom)).toBe(1);
    expect(await db.call.count({ where: { status: { not: "ended" } } })).toBe(1);

    const call = await api.current(as(bedroom));
    if (!call) throw new Error("通話が無い");
    await api.decline(as(bedroom), call.id);
  }
  expect(await db.call.count()).toBe(3);
});

test("同時に全端末へかけ合っても、どの端末も 2 つの通話には入らない", async () => {
  const api = createApi();
  const devices = [living, livingWall, bedroom, kitchen];
  const results = await Promise.all(
    devices.map((caller) => api.request(as(caller), "POST", "/", toAll())),
  );
  // 最初の 1 台が残りの 3 台を呼び出し、その 3 台は「もう通話の中にいる」
  expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409, 409]);
  for (const res of results.filter((r) => r.status === 409)) {
    expect(await failure(res)).toEqual([409, "already_in_call"]);
  }
  for (const target of devices) expect(await unfinishedCount(target)).toBe(1);
  expect(await db.call.count()).toBe(1);
});

test("同じ送り主が同時に何度かけても、通話は 1 つだけ", async () => {
  const api = createApi();
  const results = await Promise.all(
    [living, livingWall, bedroom, kitchen].map((target) =>
      api.request(memberUser, "POST", "/", toDevice(target)),
    ),
  );
  expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409, 409]);
  for (const res of results.filter((r) => r.status === 409)) {
    expect(await failure(res)).toEqual([409, "already_in_call"]);
  }
  expect(await db.call.count()).toBe(1);
  // 呼び出しが届いたのは、通った 1 つの相手だけ
  expect(api.home.sent).toHaveLength(1);
});

test("同時に出ても、どの変更も失われない。合図は、出た数だけ、入った順に届く", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toAll());

  const answers = await Promise.all(
    [livingWall, bedroom, kitchen].map((callee) => api.answer(as(callee), call.id)),
  );
  for (const answer of answers) expect(answer.call.status).toBe("active");

  const row = await stored(call.id);
  expect(row.status).toBe("active");
  expect(row.participants.map((p) => p.state)).toEqual(["joined", "joined", "joined", "joined"]);

  // かけた時の 1 度 ＋ 出た 3 度。入っている数は 1 → 2 → 3 → 4 と進み、戻らない
  const joinedCounts = api.home.sent.map(
    (sent) => sent.call.participants.filter((p) => p.state === "joined").length,
  );
  expect(joinedCounts).toEqual([1, 2, 3, 4]);
  // 始まった時刻は、最初に出た時のまま
  const answeredAt = api.home.sent[1]?.call.answeredAt;
  expect(answeredAt).toBe(row.answeredAt?.toISOString() ?? null);
  expect(api.home.sent.slice(1).every((sent) => sent.call.answeredAt === answeredAt)).toBe(true);
});

test("同じ端末が同時に何度出ても、通るのは 1 度だけ", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));
  const results = await Promise.all(
    Array.from({ length: 5 }, () => api.request(as(bedroom), "POST", `/${call.id}/answer`)),
  );
  expect(results.map((res) => res.status).sort()).toEqual([200, 409, 409, 409, 409]);
  for (const res of results.filter((r) => r.status === 409)) {
    expect(await failure(res)).toEqual([409, "not_ringing"]);
  }
  expect(api.home.sent).toHaveLength(2);
});

test("出るのと、かけた側がやめるのが同時でも、通話は 1 度だけ終わる", async () => {
  const api = createApi();
  const reasons = new Set<string>();
  for (let round = 0; round < 8; round++) {
    api.home.sent.length = 0;
    const { call } = await api.start(as(living), toDevice(bedroom));
    const [answer, leave] = await Promise.all([
      api.request(as(bedroom), "POST", `/${call.id}/answer`),
      api.request(as(living), "POST", `/${call.id}/leave`),
    ]);
    expect(leave.status).toBe(200);

    const row = await stored(call.id);
    expect(row.status).toBe("ended");
    if (answer.status === 200) {
      // 出た後で切れた
      expect(row.endReason).toBe("hung_up");
      expect(row.answeredAt).not.toBeNull();
      expect(api.home.sent.map((sent) => sent.call.status)).toEqual(["ringing", "active", "ended"]);
    } else {
      // やめた後だった
      expect(await failure(answer)).toEqual([409, "call_ended"]);
      expect(row.endReason).toBe("cancelled");
      expect(row.answeredAt).toBeNull();
      expect(api.home.sent.map((sent) => sent.call.status)).toEqual(["ringing", "ended"]);
    }
    reasons.add(row.endReason ?? "");
    expect(row.participants.every((p) => p.state !== "ringing" && p.state !== "joined")).toBe(true);
    expect(await roomExists(call.id)).toBe(false);
  }
  expect([...reasons].every((reason) => ["hung_up", "cancelled"].includes(reason))).toBe(true);
});

test("2 台が同時に切っても、終わるのは 1 度だけ", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));
  await api.answer(as(bedroom), call.id);

  const [a, b] = await Promise.all([
    api.leave(as(living), call.id),
    api.leave(as(bedroom), call.id),
  ]);
  expect(a).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(b).toEqual(a);
  expect(api.home.sent.map((sent) => sent.call.status)).toEqual(["ringing", "active", "ended"]);
});
