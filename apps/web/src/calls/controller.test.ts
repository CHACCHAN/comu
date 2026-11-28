// 通話の進行役（controller.ts）を、作り物の api・LiveKit・音・タブで確かめる。
// 本物のサーバーと映像を相手にした確認は e2e/calls.spec.ts。
import { expect, test } from "bun:test";
import type { Call, CallMedia } from "@comu/shared";
import { ApiError } from "../api";
import { createCallController, NOTE_MS, ROOM_CLOSED_GRACE_MS } from "./controller";
import type { MediaLink, MediaSession, MediaSnapshot } from "./media";
import { NOTE } from "./state";
import { ended, ID, KITCHEN, LIVING, makeCall, STUDY, USER, withJoiner } from "./testing";

const MEDIA: CallMedia = { url: "ws://livekit.test", token: "token", canPublish: true };

type Reply<T> = { resolve: (value: T) => void; reject: (error: unknown) => void };

function deferred<T>(): Reply<T> & { promise: Promise<T> } {
  let resolve: Reply<T>["resolve"] = () => {};
  let reject: Reply<T>["reject"] = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** 返事を待っている処理を、先へ進める。 */
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

/** 作り物の環境で、進行役を作る。 */
function setup(options: { mine?: string[]; heldElsewhere?: boolean } = {}) {
  let now = Date.parse("2026-11-26T09:00:00.000Z");
  let nextTimer = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const log: string[] = [];
  const sessions: Array<{ media: CallMedia; closed: boolean; setLink: (link: MediaLink) => void }> =
    [];
  const pending = {
    start: [] as Reply<{ call: Call; media: CallMedia }>[],
    answer: [] as Reply<{ call: Call; media: CallMedia }>[],
    join: [] as Reply<{ call: Call; media: CallMedia }>[],
    current: [] as Reply<Call | null>[],
  };
  const mine = new Set(options.mine ?? []);
  let holds: (callId: string) => boolean = () => false;

  const wait = <T>(queue: Reply<T>[]): Promise<T> => {
    const d = deferred<T>();
    queue.push(d);
    return d.promise;
  };

  const controller = createCallController({
    api: {
      start: (request) => {
        log.push(`start:${request.kind}`);
        return wait(pending.start);
      },
      answer: (id) => {
        log.push(`answer:${id}`);
        return wait(pending.answer);
      },
      join: (id) => {
        log.push(`join:${id}`);
        return wait(pending.join);
      },
      decline: async (id) => {
        log.push(`decline:${id}`);
        return makeCall({ caller: USER, callees: [LIVING] });
      },
      leave: async (id) => {
        log.push(`leave:${id}`);
        return makeCall({ caller: USER, callees: [LIVING] });
      },
      leaveOnExit: (id) => {
        log.push(`leaveOnExit:${id}`);
      },
      current: () => {
        log.push("current");
        return wait(pending.current);
      },
    },
    openMedia: (media) => {
      const listeners = new Set<() => void>();
      let snapshot: MediaSnapshot = {
        link: "connected",
        audioBlocked: false,
        canPublish: media.canPublish,
        mic: "on",
        camera: "on",
        preview: null,
        speaking: false,
        remotes: [],
      };
      const entry = {
        media,
        closed: false,
        setLink: (link: MediaLink) => {
          snapshot = { ...snapshot, link };
          for (const listener of listeners) listener();
        },
      };
      sessions.push(entry);
      const session: MediaSession = {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        setMic: async () => {},
        setCamera: async () => {},
        startAudio: async () => {},
        close: () => {
          entry.closed = true;
        },
      };
      return session;
    },
    sounds: {
      ring: () => {
        log.push("ring");
        return () => log.push("ring-stop");
      },
      ringback: () => {
        log.push("ringback");
        return () => log.push("ringback-stop");
      },
      chime: (kind) => {
        log.push(`chime:${kind}`);
      },
    },
    tabs: {
      record: (id) => {
        mine.add(id);
      },
      forget: (id) => {
        mine.delete(id);
      },
      isMine: (id) => mine.has(id),
      heldElsewhere: async () => options.heldElsewhere ?? false,
      serve: (next) => {
        holds = next;
        return () => {};
      },
    },
    setTimeout: (run, ms) => {
      timers.set(++nextTimer, { at: now + ms, run });
      return nextTimer;
    },
    clearTimeout: (timer) => timers.delete(timer as number),
    now: () => now,
  });
  controller.attach();

  return {
    controller,
    log,
    sessions,
    pending,
    mine,
    holds: (callId: string) => holds(callId),
    screen: () => controller.getView().screen,
    /** 時計を進め、期限が来たタイマーを動かす。 */
    advance: (ms: number) => {
      now += ms;
      for (const [id, timer] of [...timers]) {
        if (timer.at <= now && timers.delete(id)) timer.run();
      }
    },
  };
}

const ringing = makeCall({ caller: USER, callees: [LIVING] });
const answered = makeCall({ caller: USER, callees: [{ ...LIVING, state: "joined" }] });

test("かける → 呼び出し中 → 相手が出て通話中 → 相手が切って、知らせが出て、ひとりでに消える", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  expect(t.controller.getView()).toEqual({ screen: "none", starting: true });

  t.pending.start[0]?.resolve({ call: ringing, media: MEDIA });
  await started;
  expect(t.screen()).toBe("outgoing");
  expect(t.sessions).toHaveLength(1);
  expect(t.log).toEqual(["start:call", "ringback"]);

  t.controller.onCallEvent(answered);
  expect(t.screen()).toBe("talking");
  expect(t.log.at(-1)).toBe("ringback-stop");

  t.controller.onCallEvent(ended(answered, "hung_up"));
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.callOver });
  expect(t.sessions[0]?.closed).toBe(true);
  expect(t.log.at(-1)).toBe("chime:end");

  t.advance(NOTE_MS);
  expect(t.screen()).toBe("none");
});

test("かけて断られた時は、何も出さずに、理由を投げる", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.reject(new ApiError("nobody_reachable", 409));
  expect(started).rejects.toMatchObject({ code: "nobody_reachable" });
  await settle();
  expect(t.controller.getView()).toEqual({ screen: "none", starting: false });
  expect(t.sessions).toHaveLength(0);
});

test("返事より先に合図が届いても、新しい方の様子で始める", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.controller.onCallEvent(answered);
  t.pending.start[0]?.resolve({ call: ringing, media: MEDIA });
  await started;
  expect(t.screen()).toBe("talking");
  // 遅れて届いた古い合図では、戻らない
  t.controller.onCallEvent(ringing);
  expect(t.screen()).toBe("talking");
});

test("自分で切った時は、知らせを出さずにすぐ戻り、そのあとの合図は見ない", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: ringing, media: MEDIA });
  await started;

  t.controller.hangUp();
  expect(t.screen()).toBe("none");
  expect(t.sessions[0]?.closed).toBe(true);
  expect(t.log.slice(-2)).toEqual(["ringback-stop", `leave:${ID.call}`]);

  t.controller.onCallEvent(ended(ringing, "cancelled"));
  expect(t.screen()).toBe("none");
});

test("2 つのタブ: かけていないタブは、合図が届いても、鳴らしも入りもしない", () => {
  const t = setup();
  t.controller.setMe(USER);
  t.controller.onCallEvent(ringing);
  t.controller.onCallEvent(answered);
  expect(t.screen()).toBe("none");
  expect(t.sessions).toHaveLength(0);
  expect(t.log).toEqual([]);
});

test("呼び出されたタブレットは鳴り、「出る」でつなぎ、通話中になる", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  expect(t.screen()).toBe("incoming");
  expect(t.log).toEqual(["ring"]);
  expect(t.sessions).toHaveLength(0);

  t.controller.answer();
  expect(t.screen()).toBe("joining");
  expect(t.log).toEqual(["ring", "ring-stop", `answer:${ID.call}`]);
  t.pending.answer[0]?.resolve({ call: answered, media: MEDIA });
  await settle();
  const view = t.controller.getView();
  expect(view).toMatchObject({ screen: "talking", auto: false });
  expect(t.sessions).toHaveLength(1);
});

test("「出ない」で、鳴りやみ、断ったと伝える。同じ呼び出しは、もう鳴らない", () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.controller.decline();
  expect(t.screen()).toBe("none");
  expect(t.log).toEqual(["ring", "ring-stop", `decline:${ID.call}`]);
  t.controller.onCallEvent(ringing);
  expect(t.screen()).toBe("none");
});

test("かけた側がやめると、タブレットは鳴りやみ、知らせを出す", () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.controller.onCallEvent(ended(ringing, "cancelled"));
  expect(t.controller.getView()).toMatchObject({
    screen: "ended",
    note: { text: "呼び出しは、取り消されました。" },
  });
  expect(t.log).toEqual(["ring", "ring-stop", "chime:end"]);
});

test("自動で出る端末は、鳴らさずに、合図の音を出して、すぐ入る", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  const auto = makeCall({ caller: USER, callees: [{ ...LIVING, autoJoin: true }] });
  t.controller.onCallEvent(auto);
  expect(t.controller.getView()).toMatchObject({ screen: "joining", auto: true });
  expect(t.log).toEqual(["chime:auto-answer", `answer:${ID.call}`]);
  t.pending.answer[0]?.resolve({ call: answered, media: MEDIA });
  await settle();
  expect(t.controller.getView()).toMatchObject({ screen: "talking", auto: true });
});

test("放送は、ひとりでに流れ始め、放送の音で知らせる", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  const broadcast = makeCall({
    kind: "broadcast",
    caller: KITCHEN,
    callees: [
      { ...LIVING, autoJoin: true },
      { ...STUDY, autoJoin: true },
    ],
  });
  t.controller.onCallEvent(broadcast);
  expect(t.log).toEqual(["chime:broadcast", `answer:${ID.call}`]);
  const joined = makeCall({
    kind: "broadcast",
    caller: KITCHEN,
    callees: [
      { ...LIVING, state: "joined", autoJoin: true },
      { ...STUDY, autoJoin: true },
    ],
  });
  t.pending.answer[0]?.resolve({ call: joined, media: { ...MEDIA, canPublish: false } });
  await settle();
  expect(t.screen()).toBe("listening");
  expect(t.sessions[0]?.media.canPublish).toBe(false);

  t.controller.onCallEvent(ended(joined, "hung_up"));
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.broadcastOver });
});

test("出ようとした時に、もう終わっていたら、そう知らせる", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.controller.answer();
  t.pending.answer[0]?.reject(new ApiError("call_ended", 409));
  await settle();
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.alreadyOver });
  expect(t.sessions).toHaveLength(0);
});

test("「出る」が届かなかった時は、呼び出しの画面に戻して、もう一度押せるようにする", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.controller.answer();
  t.pending.answer[0]?.reject(new ApiError("network", 0));
  await settle();
  expect(t.controller.getView()).toMatchObject({ screen: "incoming", problem: "network" });
  expect(t.log.at(-1)).toBe("ring");
});

test("出ている途中に終わった時は、つながずに片付け、入ったままにしない", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.controller.answer();
  t.controller.onCallEvent(ended(ringing, "cancelled"));
  expect(t.screen()).toBe("ended");
  t.pending.answer[0]?.resolve({ call: answered, media: MEDIA });
  await settle();
  expect(t.sessions).toHaveLength(0);
  expect(t.log.at(-1)).toBe(`leave:${ID.call}`);
});

test("映像・音声の接続が戻らなかった時は、こちらから切って、知らせる", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: answered, media: MEDIA });
  await started;
  t.sessions[0]?.setLink("reconnecting");
  expect(t.screen()).toBe("talking");
  t.sessions[0]?.setLink("lost");
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.lost });
  expect(t.log.at(-1)).toBe(`leave:${ID.call}`);
});

test("サーバーが部屋を閉じた知らせが、終わりの合図より先に届いても、「接続が切れた」とは言わない", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: answered, media: MEDIA });
  await started;

  // 相手が切って、サーバーが部屋を閉じた。合図は、まだ届いていない
  t.sessions[0]?.setLink("closed");
  expect(t.screen()).toBe("talking");

  t.controller.onCallEvent(ended(answered, "hung_up"));
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.callOver });
  // 合図で片付いたので、サーバーには確かめに行かない
  t.advance(ROOM_CLOSED_GRACE_MS);
  await settle();
  expect(t.log).not.toContain("current");
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.callOver });
});

test("部屋が閉じたのに、終わりの合図が来なければ、サーバーに確かめて片付ける", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: answered, media: MEDIA });
  await started;

  t.sessions[0]?.setLink("closed");
  t.advance(ROOM_CLOSED_GRACE_MS - 1);
  expect(t.log).not.toContain("current");
  t.advance(1);
  expect(t.log.at(-1)).toBe("current");
  t.pending.current[0]?.resolve(null);
  await settle();

  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.callOver });
  expect(t.sessions[0]?.closed).toBe(true);
  expect(t.log).not.toContain(`leave:${ID.call}`);
});

test("部屋が閉じたのに、サーバーが「まだ続いている」と言う時は、こちらから切って、知らせる", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: answered, media: MEDIA });
  await started;

  t.sessions[0]?.setLink("closed");
  t.advance(ROOM_CLOSED_GRACE_MS);
  t.pending.current[0]?.resolve(answered);
  await settle();

  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.lost });
  expect(t.log.at(-1)).toBe(`leave:${ID.call}`);
});

test("開いた時: まだ呼び出されていれば、呼び出しの画面を取り戻す", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  const restored = t.controller.restore();
  t.pending.current[0]?.resolve(ringing);
  await restored;
  expect(t.screen()).toBe("incoming");
  expect(t.log).toEqual(["current", "ring"]);
});

test("開いた時: 確かめている間に呼び出しの合図が届いたら、古い返事で消さずに、確かめ直す", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  const restored = t.controller.restore();
  t.controller.onCallEvent(ringing);
  expect(t.screen()).toBe("incoming");
  // 合図より前に作られた返事（まだ通話が無かった）
  t.pending.current[0]?.resolve(null);
  await settle();
  expect(t.screen()).toBe("incoming");
  expect(t.log).toEqual(["current", "ring", "current"]);
  t.pending.current[1]?.resolve(ringing);
  await restored;
  expect(t.screen()).toBe("incoming");
});

test("開いた時: 入ったままの通話を、どの画面もつないでいなければ、切る（タブレット）", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  const restored = t.controller.restore();
  t.pending.current[0]?.resolve(answered);
  await restored;
  expect(t.screen()).toBe("none");
  expect(t.log).toEqual(["current", `leave:${ID.call}`]);
});

test("開いた時: 同じ端末のほかのタブがつないでいる通話は、切らない", async () => {
  const t = setup({ heldElsewhere: true });
  t.controller.setMe(LIVING);
  const restored = t.controller.restore();
  t.pending.current[0]?.resolve(answered);
  await restored;
  expect(t.log).toEqual(["current"]);
});

test("開いた時（利用者）: このタブがかけた通話だけを切る。ほかのブラウザの通話には、触らない", async () => {
  const stranger = setup();
  stranger.controller.setMe(USER);
  let restored = stranger.controller.restore();
  stranger.pending.current[0]?.resolve(answered);
  await restored;
  expect(stranger.log).toEqual(["current"]);

  // 読み込み直す前に、このタブがかけていた通話
  const reloaded = setup({ mine: [ID.call] });
  reloaded.controller.setMe(USER);
  restored = reloaded.controller.restore();
  reloaded.pending.current[0]?.resolve(answered);
  await restored;
  expect(reloaded.log).toEqual(["current", `leave:${ID.call}`]);
  expect(reloaded.mine.has(ID.call)).toBe(false);
});

test("人が呼び出された時: 開いている画面の全部が鳴り、1 つで出ると、ほかは黙って鳴りやむ。その通話を、ほかの画面は切らない", async () => {
  const toUser = makeCall({ caller: KITCHEN, callees: [USER] });
  const userAnswered = makeCall({ caller: KITCHEN, callees: [{ ...USER, state: "joined" }] });
  const phone = setup();
  const pc = setup();
  for (const t of [phone, pc]) {
    t.controller.setMe(USER);
    t.controller.onCallEvent(toUser);
    expect(t.screen()).toBe("incoming");
  }

  // スマホで出る
  phone.controller.answer();
  phone.pending.answer[0]?.resolve({ call: userAnswered, media: MEDIA });
  await settle();
  expect(phone.controller.getView()).toMatchObject({ screen: "talking", auto: false });

  // パソコンには「出た」の合図が届く。知らせも出さず、断りもせずに、鳴りやむ
  pc.controller.onCallEvent(userAnswered);
  expect(pc.screen()).toBe("none");
  expect(pc.log).toEqual(["ring", "ring-stop"]);
  expect(pc.sessions).toHaveLength(0);

  // パソコンの合図がつながり直しても、スマホで話している通話は、切らない
  const restored = pc.controller.restore();
  pc.pending.current[0]?.resolve(userAnswered);
  await restored;
  expect(pc.log).toEqual(["ring", "ring-stop", "current"]);
  expect(pc.screen()).toBe("none");

  // 終わった時も、話していない画面には、何も出さない
  pc.controller.onCallEvent({ ...userAnswered, status: "ended", endReason: "hung_up" });
  expect(pc.screen()).toBe("none");
});

// --- 途中から入る ---

/** キッチンとリビングの、始まっている通話。 */
const kitchenAndLiving = makeCall({ caller: KITCHEN, callees: [{ ...LIVING, state: "joined" }] });

test("途中から入る: 続いている通話に入り、映像と音声をつなぐ。返事より先に届いた合図も使う", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const joined = withJoiner(kitchenAndLiving, USER, 1);

  const joining = t.controller.join(ID.call);
  expect(t.controller.getView()).toEqual({ screen: "none", starting: true });
  expect(t.log).toEqual([`join:${ID.call}`]);
  // 返事より先に、「入った」の合図と、その後で書斎も入った合図が届く
  const withStudy = withJoiner(joined, STUDY, 2);
  t.controller.onCallEvent(joined);
  t.controller.onCallEvent(withStudy);
  expect(t.screen()).toBe("none");

  t.pending.join[0]?.resolve({ call: joined, media: MEDIA });
  await joining;
  const view = t.controller.getView();
  expect(view).toMatchObject({ screen: "talking", auto: false });
  if (view.screen !== "talking") throw new Error("通話の画面でない");
  expect(view.self).toMatchObject({ userId: ID.user, state: "joined" });
  expect(view.call.participants.map((p) => p.state)).toEqual([
    "joined",
    "joined",
    "joined",
    "joined",
  ]);
  expect(t.sessions).toHaveLength(1);
  expect(t.mine.has(ID.call)).toBe(true);

  // 切ると、ふつうの通話と同じに片付く
  t.controller.hangUp();
  expect(t.screen()).toBe("none");
  expect(t.log).toEqual([`join:${ID.call}`, `leave:${ID.call}`]);
  expect(t.sessions[0]?.closed).toBe(true);
});

test("途中から入る: 断られたら、何も出さずに元に戻り、理由を投げる。通話の途中は、入れない", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const joining = t.controller.join(ID.call);
  t.pending.join[0]?.reject(new ApiError("call_ended", 409));
  await expect(joining).rejects.toMatchObject({ code: "call_ended" });
  expect(t.controller.getView()).toEqual({ screen: "none", starting: false });
  expect(t.sessions).toHaveLength(0);

  // 呼び出されている間は、ほかの通話に入れない
  t.controller.onCallEvent(makeCall({ id: ID.otherCall, caller: KITCHEN, callees: [USER] }));
  expect(t.screen()).toBe("incoming");
  await expect(t.controller.join(ID.call)).rejects.toMatchObject({ code: "already_in_call" });
  expect(t.log.filter((entry) => entry.startsWith("join:"))).toHaveLength(1);
});

test("途中から入る: 切った通話に、入り直せる。画面には、同じ人を 1 行だけ出す", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const first = withJoiner(kitchenAndLiving, USER, 1);
  let joining = t.controller.join(ID.call);
  t.pending.join[0]?.resolve({ call: first, media: MEDIA });
  await joining;
  t.controller.hangUp();
  const left = withJoiner(kitchenAndLiving, USER, 1, "left");
  // 切った後の合図は、もう見ない
  t.controller.onCallEvent(left);
  expect(t.screen()).toBe("none");

  // 入り直すと、新しい行が足される（前の行は「切った」のまま）
  const again = withJoiner(left, USER, 2);
  joining = t.controller.join(ID.call);
  t.pending.join[1]?.resolve({ call: again, media: MEDIA });
  await joining;
  const view = t.controller.getView();
  if (view.screen !== "talking") throw new Error("通話の画面でない");
  expect(view.self.id).toBe(again.participants.at(-1)?.id ?? "");
  expect(view.call.participants.map((p) => [p.userId ?? p.deviceId, p.state])).toEqual([
    [ID.kitchen, "joined"],
    [ID.living, "joined"],
    [ID.user, "joined"],
  ]);
  expect(t.sessions).toHaveLength(2);

  // 入り直した通話の合図は、また見る（相手が切って、終わった）
  t.controller.onCallEvent(ended(again, "hung_up"));
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.callOver });
});

test("通話の途中で、誰かが入ると、音で知らせる。前からいる相手の様子が変わっただけでは、鳴らさない", async () => {
  const t = setup();
  t.controller.setMe(KITCHEN);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  const toTwo = makeCall({ caller: KITCHEN, callees: [LIVING, STUDY] });
  t.pending.start[0]?.resolve({ call: toTwo, media: MEDIA });
  await started;
  const livingIn = makeCall({
    caller: KITCHEN,
    callees: [{ ...LIVING, state: "joined" }, STUDY],
  });
  t.controller.onCallEvent(livingIn);
  // 呼び出していた書斎が出たのは、途中から入ったのとは違う
  const studyIn = makeCall({
    caller: KITCHEN,
    callees: [
      { ...LIVING, state: "joined" },
      { ...STUDY, state: "joined" },
    ],
  });
  t.controller.onCallEvent(studyIn);
  expect(t.log.filter((entry) => entry.startsWith("chime"))).toEqual([]);

  t.controller.onCallEvent(withJoiner(studyIn, USER, 1));
  expect(t.log.filter((entry) => entry.startsWith("chime"))).toEqual(["chime:auto-answer"]);
  expect(t.screen()).toBe("talking");
});

test("合図がつながり直した時: つないでいる通話は続け、その間に終わっていたら片付ける", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: ringing, media: MEDIA });
  await started;

  let restored = t.controller.restore();
  t.pending.current[0]?.resolve(answered);
  await restored;
  expect(t.screen()).toBe("talking");
  expect(t.sessions[0]?.closed).toBe(false);

  restored = t.controller.restore();
  t.pending.current[1]?.resolve(null);
  await restored;
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.callOver });
  expect(t.sessions[0]?.closed).toBe(true);
});

test("呼び出しの期限を過ぎても合図が来なければ、サーバーに確かめる", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.advance(44_000);
  expect(t.log).toEqual(["ring"]);
  t.advance(4_000);
  expect(t.log).toEqual(["ring", "current"]);
  t.pending.current[0]?.resolve(null);
  await settle();
  expect(t.controller.getView()).toEqual({ screen: "ended", note: NOTE.ringOver });
});

test("ページを閉じる時: 通話の途中なら切る。鳴っているだけなら、そのままにする", async () => {
  const t = setup();
  t.controller.setMe(LIVING);
  t.controller.onCallEvent(ringing);
  t.controller.onPageHide();
  expect(t.log).toEqual(["ring"]);

  t.controller.answer();
  t.pending.answer[0]?.resolve({ call: answered, media: MEDIA });
  await settle();
  t.controller.onPageHide();
  expect(t.log.at(-1)).toBe(`leaveOnExit:${ID.call}`);
  expect(t.sessions[0]?.closed).toBe(true);
});

test("ログアウトした・端末が削除された時は、通話を切って、片付ける", async () => {
  const t = setup();
  t.controller.setMe(USER);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  t.pending.start[0]?.resolve({ call: answered, media: MEDIA });
  await started;
  t.controller.setMe(null);
  expect(t.screen()).toBe("none");
  expect(t.sessions[0]?.closed).toBe(true);
  expect(t.log.at(-1)).toBe(`leaveOnExit:${ID.call}`);
});

test("ほかのタブに聞かれたら、持っている通話と、かけている途中だけ「持っている」と答える", async () => {
  const t = setup();
  t.controller.setMe(USER);
  expect(t.holds(ID.call)).toBe(false);
  const started = t.controller.start({ kind: "call", target: { type: "all" } });
  // かけている途中は、id が分からないので、どの通話も自分のものかもしれない
  expect(t.holds(ID.otherCall)).toBe(true);
  t.pending.start[0]?.resolve({ call: ringing, media: MEDIA });
  await started;
  expect(t.holds(ID.call)).toBe(true);
  expect(t.holds(ID.otherCall)).toBe(false);
  expect(t.mine.has(ID.call)).toBe(true);
});
