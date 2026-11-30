import { afterEach, beforeEach, expect, test } from "bun:test";
import { type MissedCall, missedCallsResponseSchema, type Principal } from "@comu/shared";
import { memberUser, resetDb } from "../../../test/helpers";
import { db } from "../../platform/db";
import {
  type Api,
  as,
  bedroom,
  cleanup,
  createApi,
  createHome,
  failure,
  kitchen,
  living,
  livingWall,
  ROOM,
} from "./test-support";

beforeEach(resetDb);
afterEach(cleanup);

async function missedOf(api: Api, principal: Principal): Promise<MissedCall[]> {
  const res = await api.request(principal, "GET", "/missed");
  expect(res.status).toBe(200);
  return missedCallsResponseSchema.parse(await res.json()).calls;
}

/** 呼び出しの期限を過ぎさせる（`ringMs: 1` の api で）。 */
async function expire(api: Api): Promise<void> {
  await Bun.sleep(5);
  await api.calls.tick();
}

/** 通話を、始まったのが `seconds` 秒前だったことにする（すぐにやめた・しばらく鳴らしてやめた、を分けるため）。 */
async function startedAgo(callId: string, seconds: number): Promise<void> {
  await db.call.update({
    where: { id: callId },
    data: { createdAt: new Date(Date.now() - seconds * 1000) },
  });
}

test("送り主がいなければ 401。片付ける時刻の形が違えば 400", async () => {
  const api = createApi();
  expect(await failure(api.request(null, "GET", "/missed"))).toEqual([401, "unauthenticated"]);
  expect(await failure(api.request(as(living), "POST", "/missed/dismiss", { until: "x" }))).toEqual(
    [400, "invalid_request"],
  );
});

test("誰も出ないまま期限が過ぎると、呼ばれた端末の不在着信になる（かけた側と、呼ばれていない端末には出ない）", async () => {
  const api = createApi({ ringMs: 1 });
  const { call } = await api.start(as(kitchen), {
    kind: "call",
    target: { type: "device", deviceId: bedroom.id },
  });
  await expire(api);

  expect(await missedOf(api, as(bedroom))).toEqual([
    {
      callId: call.id,
      from: {
        deviceId: kitchen.id,
        userId: null,
        name: kitchen.name,
        roomId: ROOM.kitchen,
        roomName: "台所",
      },
      at: call.createdAt,
    },
  ]);
  expect(await missedOf(api, as(kitchen))).toEqual([]);
  expect(await missedOf(api, as(living))).toEqual([]);
});

test("人への呼び出しも、その人の不在着信になる", async () => {
  const home = createHome();
  home.onlineUsers.add(memberUser.userId);
  const api = createApi({ ringMs: 1 }, home);
  const { call } = await api.start(as(living), {
    kind: "call",
    target: { type: "user", userId: memberUser.userId },
  });
  await expire(api);
  const missed = await missedOf(api, memberUser);
  expect(missed.map((each) => [each.callId, each.from.name])).toEqual([[call.id, living.name]]);
});

test("同じ部屋のもう 1 台が出た通話は、出なかった端末の不在着信にしない", async () => {
  const api = createApi({ ringMs: 1 });
  const { call } = await api.start(as(kitchen), {
    kind: "call",
    target: { type: "rooms", roomIds: [ROOM.living] },
  });
  await api.answer(as(living), call.id);
  await expire(api);
  expect(await missedOf(api, as(livingWall))).toEqual([]);
});

test("かけた側がやめた呼び出しは、しばらく鳴らした物だけ不在着信になる（すぐにやめたのは押し間違い）", async () => {
  const api = createApi();
  const target = { kind: "call", target: { type: "device", deviceId: bedroom.id } } as const;

  const mistaken = await api.start(as(kitchen), target);
  await api.leave(as(kitchen), mistaken.call.id);
  expect(await missedOf(api, as(bedroom))).toEqual([]);

  const given = await api.start(as(kitchen), target);
  await startedAgo(given.call.id, 10);
  await api.leave(as(kitchen), given.call.id);
  expect((await missedOf(api, as(bedroom))).map((each) => each.callId)).toEqual([given.call.id]);
});

test("「出ない」と答えた呼び出しと、放送は、不在着信にしない", async () => {
  const api = createApi({ ringMs: 1 });
  const { call } = await api.start(as(kitchen), {
    kind: "call",
    target: { type: "device", deviceId: bedroom.id },
  });
  await api.decline(as(bedroom), call.id);
  await api.start(as(kitchen), { kind: "broadcast", target: { type: "all" } });
  await expire(api);
  expect(await missedOf(api, as(bedroom))).toEqual([]);
  expect(await missedOf(api, as(living))).toEqual([]);
});

test("片付けると、その時刻までに始まった物だけが消え、画面に知らせる。7 日より前の物は出さない", async () => {
  const api = createApi({ ringMs: 1 });
  let changed = 0;
  api.bus.on("calls.changed", () => {
    changed += 1;
  });
  const target = { kind: "call", target: { type: "device", deviceId: bedroom.id } } as const;

  const old = await api.start(as(kitchen), target);
  await expire(api);
  await startedAgo(old.call.id, 8 * 24 * 60 * 60);
  const first = await api.start(as(kitchen), target);
  await expire(api);
  await startedAgo(first.call.id, 60);
  const second = await api.start(as(living), target);
  await expire(api);

  const before = await missedOf(api, as(bedroom));
  expect(before.map((each) => each.callId)).toEqual([second.call.id, first.call.id]);

  changed = 0;
  // 見ていたのは、古い方まで（その後に来た物は残る）
  const res = await api.request(as(bedroom), "POST", "/missed/dismiss", {
    until: before[1]?.at,
  });
  expect(res.status).toBe(204);
  expect(changed).toBe(1);
  expect((await missedOf(api, as(bedroom))).map((each) => each.callId)).toEqual([second.call.id]);

  // もう片付ける物が無ければ、知らせない
  changed = 0;
  await api.request(as(bedroom), "POST", "/missed/dismiss", { until: before[1]?.at });
  expect(changed).toBe(0);
});
