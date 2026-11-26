// 裏の仕事: 呼び出しの期限・LiveKit との突き合わせ・消された端末。
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import type { StartCallRequest } from "@comu/shared";
import { memberUser, resetDb } from "../../../test/helpers";
import { db } from "../../platform/db";
import type { DirectoryDevice } from "./ports";
import {
  as,
  bedroom,
  cleanup,
  createApi,
  createHome,
  DEAD_LIVEKIT,
  enterRoom,
  failure,
  kitchen,
  living,
  livingWall,
  ROOM,
  recreateRoom,
  roomExists,
  states,
  stored,
  unfinishedCount,
  until,
} from "./test-support";

beforeEach(resetDb);
afterEach(cleanup);

function toDevice(target: DirectoryDevice): StartCallRequest {
  return { kind: "call", target: { type: "device", deviceId: target.id } };
}

function toRooms(...roomIds: string[]): StartCallRequest {
  return { kind: "call", target: { type: "rooms", roomIds } };
}

const toAll: StartCallRequest = { kind: "call", target: { type: "all" } };

/** 呼び出しの期限が、かけた時にもう過ぎている api。 */
const EXPIRED = { ringMs: 0 };
/** 「入った」ことにしたら、すぐ LiveKit の部屋にいるはずとする api。 */
const NO_GRACE = { joinGraceMs: 0 };

// --- 呼び出しの期限 ---

test("期限までは、何も変えない", async () => {
  const api = createApi();
  const { call } = await api.start(as(living), toDevice(bedroom));
  await api.calls.tick();
  expect(await api.current(as(bedroom))).toEqual(call);
  expect(api.home.sent).toHaveLength(1);
  expect(await roomExists(call.id)).toBe(true);
});

test("誰も出ないまま期限が過ぎると no_answer で終わる。呼び出されていた端末は missed", async () => {
  const api = createApi(EXPIRED);
  const { call } = await api.start(as(living), toRooms(ROOM.bedroom, ROOM.kitchen));
  // 断った端末が混ざっていても、残りが出なければ「出なかった」
  await api.decline(as(kitchen), call.id);

  await api.calls.tick();
  const ended = api.home.sent[2]?.call;
  expect(ended).toMatchObject({ id: call.id, status: "ended", endReason: "no_answer" });
  expect(ended?.endedAt).not.toBeNull();
  expect(ended && states(ended)).toEqual({
    [living.name]: "left",
    [bedroom.name]: "missed",
    [kitchen.name]: "declined",
  });
  expect(api.home.sent[2]?.deviceIds).toEqual([living.id, bedroom.id, kitchen.id].sort());
  expect(await roomExists(call.id)).toBe(false);
  expect(await api.current(as(living))).toBeNull();
  expect(await failure(api.request(as(bedroom), "POST", `/${call.id}/answer`))).toEqual([
    409,
    "call_ended",
  ]);

  // もう 1 度見ても、何も起きない
  await api.calls.tick();
  expect(api.home.sent).toHaveLength(3);
});

test("何台もの通話は、期限が過ぎても続く。出なかった端末だけが missed になる", async () => {
  const api = createApi(EXPIRED);
  const { call } = await api.start(as(living), toAll);
  await api.answer(as(bedroom), call.id);

  await api.calls.tick();
  expect(api.home.sent).toHaveLength(3);
  const after = api.home.sent[2]?.call;
  expect(after).toMatchObject({ status: "active", endReason: null, endedAt: null });
  expect(after && states(after)).toEqual({
    [living.name]: "joined",
    [livingWall.name]: "missed",
    [bedroom.name]: "joined",
    [kitchen.name]: "missed",
  });
  expect(await roomExists(call.id)).toBe(true);
  // 出なかった端末は空く。出るには、もう遅い
  expect(await unfinishedCount(kitchen)).toBe(0);
  expect(await failure(api.request(as(kitchen), "POST", `/${call.id}/answer`))).toEqual([
    409,
    "not_ringing",
  ]);

  await api.calls.tick();
  expect(api.home.sent).toHaveLength(3);
});

test("呼び出し中の相手を待っていた 1 台だけの通話は、期限が過ぎると hung_up で終わる", async () => {
  const api = createApi(EXPIRED);
  const { call } = await api.start(as(living), toRooms(ROOM.bedroom, ROOM.kitchen));
  await api.answer(as(bedroom), call.id);
  // かけた側が切る。台所をまだ呼び出しているので、寝室は待つ
  expect(await api.leave(as(living), call.id)).toMatchObject({ status: "active" });

  await api.calls.tick();
  const row = await stored(call.id);
  expect(row).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(Object.fromEntries(row.participants.map((p) => [p.name, p.state]))).toEqual({
    [living.name]: "left",
    [bedroom.name]: "left",
    [kitchen.name]: "missed",
  });
  expect(api.home.sent.map((sent) => sent.call.status)).toEqual([
    "ringing",
    "active",
    "active",
    "ended",
  ]);
});

test("start すると、期限を自分で見る。stop すると、見なくなる。どちらも何度呼んでもよい", async () => {
  const api = createApi({ ...EXPIRED, tickMs: 5 });
  // まだ始めていないので、期限が過ぎていても変わらない
  const { call } = await api.start(as(living), toDevice(bedroom));
  await Bun.sleep(30);
  expect(await api.current(as(living))).toEqual(call);

  await api.calls.start();
  await api.calls.start();
  await until(() => api.home.sent.length === 2, "期限が過ぎて、終わる");
  const ended = api.home.sent[1]?.call;
  expect(ended).toMatchObject({ id: call.id, status: "ended", endReason: "no_answer" });
  expect(Date.parse(ended?.endedAt ?? "")).toBeGreaterThanOrEqual(Date.parse(call.ringUntil));

  await api.calls.stop();
  await api.calls.stop();
  const second = await api.start(as(living), toDevice(bedroom));
  await Bun.sleep(30);
  expect(await api.current(as(living))).toEqual(second.call);
  expect(api.home.sent).toHaveLength(3);

  // また始めれば、止まっていた間に過ぎた期限を拾う
  await api.calls.start();
  await until(() => api.home.sent.length === 4, "止まっていた間の期限を拾う");
  expect(api.home.sent[3]?.call).toMatchObject({ id: second.call.id, endReason: "no_answer" });
});

test("api を立て直しても、前の api が作った通話の期限を拾う", async () => {
  const home = createHome();
  const before = createApi(EXPIRED, home);
  const { call } = await before.start(as(living), toDevice(bedroom));
  // 前の api は、期限を見ないまま止まった
  await before.calls.stop();

  const after = createApi({ tickMs: 5 }, home);
  await after.calls.start();
  await until(() => home.sent.length === 2, "立て直した api が終える");
  expect(home.sent[1]?.call).toMatchObject({
    id: call.id,
    status: "ended",
    endReason: "no_answer",
  });
  // 合図は commit の前、部屋を消すのは commit の後
  await until(async () => !(await roomExists(call.id)), "部屋が消える");
});

test("api が 2 台あっても、期限で終わるのは 1 度だけ。合図も 1 度だけ", async () => {
  const home = createHome();
  const a = createApi(EXPIRED, home);
  const b = createApi(EXPIRED, home);

  for (let round = 0; round < 4; round++) {
    home.sent.length = 0;
    const first = await a.start(as(living), toDevice(bedroom));
    const second = await b.start(as(livingWall), toDevice(kitchen));
    await Promise.all([a.calls.tick(), b.calls.tick(), a.calls.tick(), b.calls.tick()]);

    for (const { call } of [first, second]) {
      const ended = home.sent.filter((s) => s.call.id === call.id && s.call.status === "ended");
      expect(ended).toHaveLength(1);
      expect(ended[0]?.call.endReason).toBe("no_answer");
    }
    expect(home.sent).toHaveLength(4);
  }
});

test("裏の仕事が 2 台で動いていても、期限で終わるのは 1 度だけ", async () => {
  const home = createHome();
  const a = createApi({ ...EXPIRED, tickMs: 2 }, home);
  const b = createApi({ ...EXPIRED, tickMs: 2 }, home);
  const first = await a.start(as(living), toDevice(bedroom));
  const second = await b.start(memberUser, toRooms(ROOM.kitchen));

  await a.calls.start();
  await b.calls.start();
  const endedOf = (callId: string) =>
    home.sent.filter((s) => s.call.id === callId && s.call.status === "ended");
  await until(
    () => endedOf(first.call.id).length > 0 && endedOf(second.call.id).length > 0,
    "2 つとも終わる",
  );
  // 遅れてもう 1 度出ることも無い
  await Bun.sleep(40);
  expect(endedOf(first.call.id)).toHaveLength(1);
  expect(endedOf(second.call.id)).toHaveLength(1);
  expect(home.sent).toHaveLength(4);
});

test("出るのと期限が同時でも、通話は「始まる」か「出なかった」のどちらか 1 つになる", async () => {
  const api = createApi(EXPIRED);
  for (let round = 0; round < 8; round++) {
    api.home.sent.length = 0;
    const { call } = await api.start(as(living), toDevice(bedroom));
    const [answer] = await Promise.all([
      api.request(as(bedroom), "POST", `/${call.id}/answer`),
      api.calls.tick(),
    ]);

    const row = await stored(call.id);
    if (answer.status === 200) {
      // 先に出た: 期限は、もう何もしない
      expect(row).toMatchObject({ status: "active", endReason: null });
      expect(api.home.sent.map((sent) => sent.call.status)).toEqual(["ringing", "active"]);
      await api.calls.tick();
      expect(api.home.sent).toHaveLength(2);
      await api.leave(as(living), call.id);
    } else {
      // 先に期限が来た
      expect(await failure(answer)).toEqual([409, "call_ended"]);
      expect(row).toMatchObject({ status: "ended", endReason: "no_answer", answeredAt: null });
      expect(api.home.sent.map((sent) => sent.call.status)).toEqual(["ringing", "ended"]);
    }
  }
});

// --- LiveKit との突き合わせ ---

test("始まった通話で、LiveKit の部屋に現れない参加者は、待った後で、出たものとして扱う", async () => {
  const api = createApi(NO_GRACE);
  const { call } = await api.start(as(living), toDevice(bedroom));

  // まだ誰も出ていない通話は、突き合わせない（呼び出しの期限で終わる）
  await api.calls.tick();
  expect(await api.current(as(bedroom))).toEqual(call);
  expect(api.home.sent).toHaveLength(1);

  // 出たのに、2 台とも LiveKit の部屋にいない
  await api.answer(as(bedroom), call.id);
  await api.calls.tick();
  expect(await stored(call.id)).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(api.home.sent).toHaveLength(3);
  expect(api.home.sent[2]?.call && states(api.home.sent[2].call)).toEqual({
    [living.name]: "left",
    [bedroom.name]: "left",
  });
  expect(await roomExists(call.id)).toBe(false);
});

test("待つ長さは、通話が始まった時と、その参加者が入った時の、遅い方から数える", async () => {
  const api = createApi({ joinGraceMs: 60_000 });
  const { call, media } = await api.start(as(living), toAll);
  await api.answer(as(bedroom), call.id);
  await api.answer(as(kitchen), call.id);
  // 時計を待たずに、記録の時刻を昔にする
  const longAgo = new Date(Date.now() - 120_000);
  const joinedLongAgo = (target: DirectoryDevice) =>
    db.callParticipant.updateMany({
      where: { callId: call.id, deviceId: target.id },
      data: { joinedAt: longAgo },
    });

  // 待つ長さの間は、部屋にいなくても何もしない
  await api.calls.tick();
  expect(api.home.sent).toHaveLength(3);

  // かけた側が「入った」のは昔でも、通話が始まったのが今なら、まだ待つ
  await joinedLongAgo(living);
  await api.calls.tick();
  expect(api.home.sent).toHaveLength(3);

  // 通話が始まったのも昔になると、昔から入っているのに部屋にいない 2 台が、出たことになる。
  // 台所は入ったばかり。リビングの壁は、まだ呼び出されている
  await joinedLongAgo(bedroom);
  await db.call.update({ where: { id: call.id }, data: { answeredAt: longAgo } });
  await api.calls.tick();
  const row = await stored(call.id);
  expect(row.status).toBe("active");
  expect(Object.fromEntries(row.participants.map((p) => [p.name, p.state]))).toEqual({
    [living.name]: "left",
    [livingWall.name]: "ringing",
    [bedroom.name]: "left",
    [kitchen.name]: "joined",
  });
  // 2 台が出たことになった変更は、まとめて 1 度だけ届く
  expect(api.home.sent).toHaveLength(4);

  // 出たことにされた後でも、渡してあったトークンは使えてしまう。記録は変えない
  await enterRoom(call.id, media.token);
  await api.calls.tick();
  expect(api.home.sent).toHaveLength(4);
});

test("LiveKit の部屋にいる間は何もしない。webhook なしで部屋から消えたら、出たものとして扱う", async () => {
  const api = createApi(NO_GRACE);
  const { call, media } = await api.start(as(living), toDevice(bedroom));
  const caller = await enterRoom(call.id, media.token);
  const answered = await api.answer(as(bedroom), call.id);
  const callee = await enterRoom(call.id, answered.media.token);

  await api.calls.tick();
  await api.calls.tick();
  expect(await api.current(as(living))).toEqual(answered.call);
  expect(api.home.sent).toHaveLength(2);

  // 寝室の端末が、何も言わずに消えた
  await callee.leave();
  await api.calls.tick();
  const row = await stored(call.id);
  expect(row).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(api.home.sent).toHaveLength(3);
  expect(api.home.sent[2]?.call).toMatchObject({ id: call.id, status: "ended" });
  // 部屋を消したので、残っていたかけた側も切れる
  expect(await roomExists(call.id)).toBe(false);
  await caller.leave();
});

test("出たのに LiveKit の部屋に現れない受ける側も、待った後で、出たものとして扱う", async () => {
  const api = createApi(NO_GRACE);
  const { call, media } = await api.start(as(living), toRooms(ROOM.bedroom, ROOM.kitchen));
  await enterRoom(call.id, media.token);
  await api.answer(as(bedroom), call.id);

  await api.calls.tick();
  // 寝室は消えたが、台所をまだ呼び出しているので、通話は続く
  const row = await stored(call.id);
  expect(row.status).toBe("active");
  expect(Object.fromEntries(row.participants.map((p) => [p.name, p.state]))).toEqual({
    [living.name]: "joined",
    [bedroom.name]: "left",
    [kitchen.name]: "ringing",
  });
  expect(api.home.sent).toHaveLength(3);
});

test("LiveKit に聞けない時は、突き合わせで何も変えない", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    const home = createHome();
    const api = createApi(NO_GRACE, home);
    const blind = createApi({ ...NO_GRACE, livekit: DEAD_LIVEKIT }, home);
    const { call } = await api.start(as(living), toDevice(bedroom));
    const answered = await api.answer(as(bedroom), call.id);

    await blind.calls.tick();
    expect(await api.current(as(living))).toEqual(answered.call);
    expect(home.sent).toHaveLength(2);
    expect(log).toHaveBeenCalled();

    // 聞ける api は、変える
    await api.calls.tick();
    expect((await stored(call.id)).status).toBe("ended");
  } finally {
    log.mockRestore();
  }
});

test("終わった通話の部屋が LiveKit にまた出来ていたら、消す。終わっていない通話の部屋は消さない", async () => {
  const api = createApi();
  const ended = await api.start(as(living), toDevice(bedroom));
  await api.leave(as(living), ended.call.id);
  expect(await roomExists(ended.call.id)).toBe(false);
  // 終わる直前に渡したトークンで、誰かが入り直した
  await recreateRoom(ended.call.id);
  const ongoing = await api.start(as(living), toDevice(bedroom));

  await api.calls.tick();
  expect(await roomExists(ended.call.id)).toBe(false);
  expect(await roomExists(ongoing.call.id)).toBe(true);
  expect(api.home.sent).toHaveLength(3);
});

// --- 消された端末 ---

test("端末が消されたら、呼び出されていた通話は「出ない」、入っていた通話は「出た」として扱う", async () => {
  const api = createApi();
  await api.calls.start();

  // 呼び出されていた 1 台だけの相手が消えた
  const first = await api.start(as(living), toDevice(bedroom));
  await api.bus.emit("device.deleted", { deviceId: bedroom.id });
  expect(await stored(first.call.id)).toMatchObject({ status: "ended", endReason: "declined" });
  expect(api.home.sent).toHaveLength(2);
  expect(api.home.sent[1]?.call && states(api.home.sent[1].call)).toEqual({
    [living.name]: "left",
    [bedroom.name]: "declined",
  });
  expect(await roomExists(first.call.id)).toBe(false);

  // 入っていた端末が消えた: 2 台残るので、通話は続く。消えた端末は、LiveKit の部屋からも出される
  api.home.sent.length = 0;
  const second = await api.start(as(living), toAll);
  const answered = await api.answer(as(bedroom), second.call.id);
  await api.answer(as(kitchen), second.call.id);
  const gone = await enterRoom(second.call.id, answered.media.token);
  await api.bus.emit("device.deleted", { deviceId: bedroom.id });
  await gone.leave();
  const row = await stored(second.call.id);
  expect(row.status).toBe("active");
  expect(Object.fromEntries(row.participants.map((p) => [p.name, p.state]))).toEqual({
    [living.name]: "joined",
    [livingWall.name]: "ringing",
    [bedroom.name]: "left",
    [kitchen.name]: "joined",
  });
  expect(api.home.sent).toHaveLength(4);

  // 通話にいない端末が消えても、何も起きない
  await api.bus.emit("device.deleted", { deviceId: bedroom.id });
  expect(api.home.sent).toHaveLength(4);

  // かけた側の端末が消えた: 残りが 1 台で、呼び出し中の相手もいるので待つ → その相手も消えると終わる
  await api.bus.emit("device.deleted", { deviceId: living.id });
  expect((await stored(second.call.id)).status).toBe("active");
  await api.bus.emit("device.deleted", { deviceId: livingWall.id });
  expect(await stored(second.call.id)).toMatchObject({ status: "ended", endReason: "hung_up" });
  expect(api.home.sent).toHaveLength(6);
});

test("誰も出る前に、かけた側の端末が消されたら cancelled", async () => {
  const api = createApi();
  await api.calls.start();
  const { call } = await api.start(as(living), toDevice(bedroom));
  await api.bus.emit("device.deleted", { deviceId: living.id });
  expect(await stored(call.id)).toMatchObject({ status: "ended", endReason: "cancelled" });
  expect(await unfinishedCount(bedroom)).toBe(0);
});

test("消された端末を聞くのは、start から stop の間だけ。何度 start しても 1 つ", async () => {
  const api = createApi();
  expect(api.bus.listenerCount()).toBe(0);
  await api.calls.start();
  await api.calls.start();
  expect(api.bus.listenerCount()).toBe(1);
  await api.calls.stop();
  await api.calls.stop();
  expect(api.bus.listenerCount()).toBe(0);
});
