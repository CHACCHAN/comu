// LiveKit からの知らせ（webhook）。本物の LiveKit が送る形は、test-support.ts の `signedWebhook` と同じ:
// 本文は JSON、`Content-Type: application/webhook+json`、`Authorization` に本文の SHA-256 を入れた JWT。
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { StartCallRequest } from "@comu/shared";
import { resetDb } from "../../../test/helpers";
import type { DirectoryDevice } from "./ports";
import {
  as,
  bedroom,
  cleanup,
  createApi,
  enterRoom,
  failure,
  kitchen,
  living,
  participantLeft,
  participantOf,
  postWebhook,
  ROOM,
  roomExists,
  signedWebhook,
  states,
  stored,
  UNKNOWN_ID,
} from "./test-support";

beforeEach(resetDb);
afterEach(cleanup);

function toDevice(target: DirectoryDevice): StartCallRequest {
  return { kind: "call", target: { type: "device", deviceId: target.id } };
}

function left(callId: string, participantId: string, event = "participant_left") {
  return { event, room: { name: callId }, participant: { identity: participantId } };
}

test("participant_left: その参加者が出たことになり、通話の決まりどおりに終わる。合図は 1 度", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));
  const answered = await api.answer(as(bedroom), call.id);
  const callee = participantOf(answered.call, bedroom);

  const res = await participantLeft(api, call.id, callee.id);
  expect(await res.json()).toEqual({ ok: true });
  const row = await stored(call.id);
  expect(row).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(api.home.sent).toHaveLength(3);
  expect(states(api.home.sent[2]?.call ?? call)).toEqual({
    [living.name]: "left",
    [bedroom.name]: "left",
  });
  expect(await roomExists(call.id)).toBe(false);

  // 同じ知らせがもう 1 度届いても（LiveKit は送り直すことがある）、何も起きない
  await participantLeft(api, call.id, callee.id);
  expect(api.home.sent).toHaveLength(3);
});

test("何台もの通話では、出た参加者だけが変わり、通話は続く", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), {
    kind: "call",
    target: { type: "rooms", roomIds: [ROOM.bedroom, ROOM.kitchen] },
  });
  await api.answer(as(bedroom), call.id);
  await api.answer(as(kitchen), call.id);

  await participantLeft(api, call.id, participantOf(call, kitchen).id);
  const row = await stored(call.id);
  expect(row.status).toBe("active");
  expect(Object.fromEntries(row.participants.map((p) => [p.name, p.state]))).toEqual({
    [living.name]: "joined",
    [bedroom.name]: "joined",
    [kitchen.name]: "left",
  });
  expect(api.home.sent).toHaveLength(4);
});

test("participant_connection_aborted（入りきる前に切れた）も、出たものとして扱う", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));

  await participantLeft(
    api,
    call.id,
    participantOf(call, living).id,
    "participant_connection_aborted",
  );
  expect(await stored(call.id)).toMatchObject({ status: "ended", endReason: "cancelled" });
  expect(api.home.sent).toHaveLength(2);
});

test("つなぎ直して、いま LiveKit の部屋にいる参加者への遅れた知らせでは、切らない", async () => {
  const api = createApi();
  const { call, media } = await api.start(as(living), toDevice(bedroom));
  await api.answer(as(bedroom), call.id);
  await enterRoom(call.id, media.token);

  await participantLeft(api, call.id, participantOf(call, living).id);
  expect((await stored(call.id)).status).toBe("active");
  expect(api.home.sent).toHaveLength(2);
});

test("署名が無い・違う・本文と合わない webhook は 401。何も変えない", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));
  const answered = await api.answer(as(bedroom), call.id);
  const payload = left(call.id, participantOf(call, bedroom).id);
  const good = await signedWebhook(payload);
  const forged = await signedWebhook(payload, "another-secret-another-secret-0000000");
  const other = await signedWebhook(left(call.id, participantOf(call, living).id));

  const attempts: [string, string | undefined][] = [
    [good.body, undefined],
    [good.body, ""],
    [good.body, "not-a-jwt"],
    [good.body, `Bearer ${good.authorization}`],
    // 別の秘密で署名した
    [forged.body, forged.authorization],
    // 署名は本物だが、本文が別の物
    [good.body, other.authorization],
    [`${good.body} `, good.authorization],
  ];
  for (const [body, authorization] of attempts) {
    expect(await failure(postWebhook(api, body, authorization))).toEqual([
      401,
      "invalid_signature",
    ]);
  }
  expect(await api.current(as(bedroom))).toEqual(answered.call);
  expect(api.home.sent).toHaveLength(2);

  // 同じ本文でも、正しい署名なら通る
  expect((await postWebhook(api, good.body, good.authorization)).status).toBe(200);
  expect((await stored(call.id)).status).toBe("ended");
});

test("知らない部屋・知らない参加者・関係ない知らせは、200 で黙って捨てる", async () => {
  const api = createApi();
  const first = await api.start(as(living), toDevice(bedroom));
  const second = await api.start(as(kitchen), {
    kind: "call",
    target: { type: "rooms", roomIds: [ROOM.living] },
  });
  const caller = participantOf(first.call, living);
  const ringing = participantOf(first.call, bedroom);

  const ignored: unknown[] = [
    // ほかの api（開発・e2e・ほかの試験）の部屋
    left(UNKNOWN_ID, caller.id),
    left("e2e-room-not-a-uuid", "someone"),
    // 知っている部屋の、知らない参加者・別の通話の参加者
    left(first.call.id, UNKNOWN_ID),
    left(first.call.id, "not-a-uuid"),
    left(first.call.id, participantOf(second.call, kitchen).id),
    // まだ入っていない参加者
    left(first.call.id, ringing.id),
    // 部屋や参加者が書いていない
    { event: "participant_left" },
    { event: "participant_left", room: { name: first.call.id } },
    // 通話が使わない知らせ
    { event: "room_started", room: { name: first.call.id } },
    { event: "room_finished", room: { name: first.call.id } },
    left(first.call.id, caller.id, "participant_joined"),
    left(first.call.id, caller.id, "track_published"),
    {},
  ];
  for (const payload of ignored) {
    const { body, authorization } = await signedWebhook(payload);
    const res = await postWebhook(api, body, authorization);
    expect([JSON.stringify(payload), res.status]).toEqual([JSON.stringify(payload), 200]);
  }
  expect(await api.current(as(living))).toEqual(first.call);
  expect(await api.current(as(kitchen))).toEqual(second.call);
  expect(api.home.sent).toHaveLength(2);

  // 終わった通話の知らせ（部屋を消した時に、LiveKit が全員分を送ってくる）も捨てる
  const ended = await api.leave(as(living), first.call.id);
  await participantLeft(api, first.call.id, caller.id);
  expect(api.home.sent).toHaveLength(3);
  expect(api.home.sent[2]?.call).toEqual(ended);
});
