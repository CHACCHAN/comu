// 通話の決まり（state.ts）を確かめる: どの画面を出すか、2 つのタブの決まり、取り戻す時の決まり。
import { describe, expect, test } from "bun:test";
import {
  decideOnEvent,
  decideOnRestore,
  endNoteOf,
  type Local,
  latestOf,
  meOf,
  NOTE,
  nameOf,
  presentParticipants,
  progressOf,
  screenOf,
  selfIn,
} from "./state";
import { ended, ID, KITCHEN, LIVING, makeCall, STUDY, USER, withJoiner } from "./testing";

const NOTHING_CLOSED: ReadonlySet<string> = new Set();
const IDLE: Local = { phase: "idle" };

const ringing = makeCall({ caller: USER, callees: [LIVING] });
const answered = makeCall({ caller: USER, callees: [{ ...LIVING, state: "joined" }] });

describe("自分を見つける", () => {
  test("利用者は userId、端末は deviceId で見つける", () => {
    expect(selfIn(ringing, USER)?.role).toBe("caller");
    expect(selfIn(ringing, LIVING)?.role).toBe("callee");
    expect(selfIn(ringing, STUDY)).toBeNull();
  });

  test("送り主から、通話の中の印を作る", () => {
    expect(meOf(null)).toBeNull();
    expect(
      meOf({ kind: "user", userId: ID.user, name: "みのり", email: null, isAdmin: false }),
    ).toEqual(USER);
    expect(
      meOf({ kind: "device", deviceId: ID.living, name: "リビング", roomId: ID.livingRoom }),
    ).toEqual(LIVING);
  });
});

describe("途中から入る・入り直す（同じ端末・人の行が、2 つ以上になる）", () => {
  const talking = makeCall({ caller: KITCHEN, callees: [{ ...LIVING, state: "joined" }] });
  const left = withJoiner(talking, USER, 1, "left");
  const back = withJoiner(left, USER, 2);

  test("いまの自分は、入っている行。入っている行が無ければ、いちばん後に足された行", () => {
    expect(selfIn(back, USER)).toMatchObject({ id: back.participants.at(-1)?.id, state: "joined" });
    const leftAgain = withJoiner(withJoiner(left, USER, 3, "declined"), STUDY, 2);
    expect(selfIn(leftAgain, USER)?.state).toBe("declined");
    // 行の並びが入れ替わっていても、同じ
    const shuffled = { ...back, participants: [...back.participants].reverse() };
    expect(selfIn(shuffled, USER)?.state).toBe("joined");
  });

  test("画面に出す並びは、同じ端末・人を 1 行にする（いまの行。無ければ、後の行）", () => {
    expect(presentParticipants(talking)).toBe(talking.participants);
    expect(presentParticipants(back).map((p) => [nameOf(p), p.state])).toEqual([
      ["キッチン", "joined"],
      ["リビング", "joined"],
      ["田中 みのり さん", "joined"],
    ]);
    expect(presentParticipants(left).map((p) => p.state)).toEqual(["joined", "joined", "left"]);
  });

  test("行が足されるたびに、通話は「進んだ」ことになる（古い写しで、上書きしない）", () => {
    expect(progressOf(left)).toBeGreaterThan(progressOf(withJoiner(talking, USER, 1)));
    expect(progressOf(back)).toBeGreaterThan(progressOf(left));
    expect(latestOf(back, left)).toBe(back);
    expect(latestOf(left, back)).toBe(back);
  });

  test("入ろうとしている間に届いた、自分が入った通話の合図は、返事が来るまで取っておく", () => {
    const joined = withJoiner(talking, USER, 1);
    expect(decideOnEvent({ phase: "starting" }, joined, USER, NOTHING_CLOSED)).toEqual({
      do: "keep",
      call: joined,
    });
    // 何もしていない画面（同じ人の、ほかの画面）は、鳴らさず、何も出さない
    expect(decideOnEvent(IDLE, joined, USER, NOTHING_CLOSED)).toEqual({ do: "ignore" });
    // 呼び出されただけの合図は、かけている途中には、取っておかない
    const called = makeCall({ id: ID.otherCall, caller: KITCHEN, callees: [USER] });
    expect(decideOnEvent({ phase: "starting" }, called, USER, NOTHING_CLOSED)).toEqual({
      do: "ignore",
    });
  });
});

describe("出す画面", () => {
  test("何もしていない時・かけている途中は、何も出さない", () => {
    expect(screenOf(IDLE, USER)).toBeNull();
    expect(screenOf({ phase: "starting" }, USER)).toBeNull();
  });

  test("かけた側は、誰かが出るまで「呼び出している」、出たら「通話中」", () => {
    expect(screenOf({ phase: "in", call: ringing }, USER)).toBe("outgoing");
    expect(screenOf({ phase: "in", call: answered }, USER)).toBe("talking");
  });

  test("受ける側は、呼び出し → 出ている途中 → 通話中", () => {
    expect(screenOf({ phase: "incoming", call: ringing }, LIVING)).toBe("incoming");
    expect(screenOf({ phase: "joining", call: ringing }, LIVING)).toBe("joining");
    expect(screenOf({ phase: "in", call: answered }, LIVING)).toBe("talking");
  });

  test("放送は、かけた側が「放送している」、受ける側が「聞いている」", () => {
    const broadcast = makeCall({
      kind: "broadcast",
      caller: KITCHEN,
      callees: [{ ...LIVING, state: "joined", autoJoin: true }],
    });
    expect(screenOf({ phase: "in", call: broadcast }, KITCHEN)).toBe("broadcasting");
    expect(screenOf({ phase: "in", call: broadcast }, LIVING)).toBe("listening");
    // まだ誰にも届いていなくても、かけた側は放送の画面
    const starting = makeCall({ kind: "broadcast", caller: KITCHEN, callees: [LIVING] });
    expect(screenOf({ phase: "in", call: starting }, KITCHEN)).toBe("broadcasting");
  });
});

describe("新しい写しと、古い写し", () => {
  test("通話が進むほど、数が大きくなる", () => {
    const steps = [
      ringing,
      answered,
      makeCall({ caller: USER, callees: [{ ...LIVING, state: "left" }], status: "active" }),
      ended(answered, "hung_up"),
    ].map(progressOf);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps).size).toBe(steps.length);
  });

  test("遅れて届いた古い写しでは、置き換えない", () => {
    expect(latestOf(answered, ringing)).toBe(answered);
    expect(latestOf(ringing, answered)).toBe(answered);
    // 同じ進み具合なら、届いた方
    const again = { ...ringing };
    expect(latestOf(ringing, again)).toBe(again);
  });
});

describe("合図が届いた時", () => {
  test("呼び出されたタブレットは、鳴らす", () => {
    expect(decideOnEvent(IDLE, ringing, LIVING, NOTHING_CLOSED)).toEqual({
      do: "ring",
      call: ringing,
    });
  });

  test("自分のいない通話は、見ない", () => {
    expect(decideOnEvent(IDLE, ringing, STUDY, NOTHING_CLOSED).do).toBe("ignore");
  });

  test("2 つのタブ: かけていないタブは、自分がかけた側の通話を出さない（鳴らしも、入りもしない）", () => {
    expect(decideOnEvent(IDLE, ringing, USER, NOTHING_CLOSED).do).toBe("ignore");
    expect(decideOnEvent(IDLE, answered, USER, NOTHING_CLOSED).do).toBe("ignore");
    expect(decideOnEvent(IDLE, ended(answered, "hung_up"), USER, NOTHING_CLOSED).do).toBe("ignore");
  });

  test("2 つのタブ: かけたタブは、その通話の合図で置き換える", () => {
    const local: Local = { phase: "in", call: ringing };
    expect(decideOnEvent(local, answered, USER, NOTHING_CLOSED)).toEqual({
      do: "update",
      call: answered,
    });
  });

  test("かけている途中に届いた合図は、返事が来るまで取っておく", () => {
    expect(decideOnEvent({ phase: "starting" }, answered, USER, NOTHING_CLOSED)).toEqual({
      do: "keep",
      call: answered,
    });
  });

  test("同じ端末の別の画面が出た時は、鳴っている方を黙って片付ける", () => {
    const local: Local = { phase: "incoming", call: ringing };
    expect(decideOnEvent(local, answered, LIVING, NOTHING_CLOSED)).toEqual({
      do: "finish",
      call: answered,
      note: null,
    });
  });

  test("ほかの部屋が出たあとも、自分はまだ呼び出されている", () => {
    const both = makeCall({ caller: KITCHEN, callees: [LIVING, STUDY] });
    const studyAnswered = makeCall({
      caller: KITCHEN,
      callees: [LIVING, { ...STUDY, state: "joined" }],
    });
    const local: Local = { phase: "incoming", call: both };
    expect(decideOnEvent(local, studyAnswered, LIVING, NOTHING_CLOSED).do).toBe("update");
    // 出ないまま呼び出しが終わったら、通話が続いていても、自分の画面は片付ける
    const missed = makeCall({
      caller: KITCHEN,
      callees: [
        { ...LIVING, state: "missed" },
        { ...STUDY, state: "joined" },
      ],
    });
    expect(decideOnEvent(local, missed, LIVING, NOTHING_CLOSED)).toEqual({
      do: "finish",
      call: missed,
      note: NOTE.ringOver,
    });
  });

  test("終わった合図で片付け、理由を知らせる", () => {
    const local: Local = { phase: "in", call: ringing };
    const declined = ended(
      makeCall({ caller: USER, callees: [{ ...LIVING, state: "declined" }] }),
      "declined",
    );
    const decision = decideOnEvent(local, declined, USER, NOTHING_CLOSED);
    expect(decision).toMatchObject({ do: "finish" });
    expect(decision.do === "finish" && decision.note?.text).toBe(
      "リビングは、いまは出られないそうです。",
    );
  });

  test("もう片付けた通話・ほかの通話・古い写しは、見ない", () => {
    const local: Local = { phase: "in", call: answered };
    expect(decideOnEvent(local, answered, USER, new Set([ID.call])).do).toBe("ignore");
    const other = makeCall({ id: ID.otherCall, caller: KITCHEN, callees: [LIVING] });
    expect(decideOnEvent({ phase: "in", call: answered }, other, LIVING, NOTHING_CLOSED).do).toBe(
      "ignore",
    );
    expect(decideOnEvent(local, ringing, USER, NOTHING_CLOSED).do).toBe("ignore");
  });

  test("入っていたのに、サーバーが「出た」と言う時は、片付ける", () => {
    const local: Local = { phase: "in", call: answered };
    const dropped = makeCall({
      caller: KITCHEN,
      callees: [
        { ...LIVING, state: "left" },
        { ...STUDY, state: "joined" },
      ],
    });
    expect(
      decideOnEvent({ phase: "in", call: { ...dropped } }, dropped, LIVING, NOTHING_CLOSED).do,
    ).toBe("finish");
    expect(decideOnEvent(local, answered, LIVING, NOTHING_CLOSED).do).toBe("update");
  });
});

describe("取り戻す時（開いた時・合図がつながり直した時）", () => {
  test("まだ呼び出されていれば、呼び出しの画面を取り戻す", () => {
    expect(decideOnRestore(IDLE, ringing, LIVING, NOTHING_CLOSED)).toEqual({
      do: "ring",
      call: ringing,
    });
  });

  test("自分で断った呼び出しは、取り戻さない", () => {
    expect(decideOnRestore(IDLE, ringing, LIVING, new Set([ID.call])).do).toBe("ignore");
  });

  test("入ったままなのに、この画面がつないでいない通話は、持ち主を確かめて切る", () => {
    expect(decideOnRestore(IDLE, answered, LIVING, NOTHING_CLOSED)).toEqual({
      do: "orphan",
      callId: ID.call,
    });
    // かけた側（まだ誰も出ていない）も同じ
    expect(decideOnRestore(IDLE, ringing, USER, NOTHING_CLOSED)).toEqual({
      do: "orphan",
      callId: ID.call,
    });
  });

  test("この画面がつないでいる通話は、そのまま続け、新しい写しに置き換える", () => {
    expect(decideOnRestore({ phase: "in", call: ringing }, answered, USER, NOTHING_CLOSED)).toEqual(
      { do: "update", call: answered },
    );
    // 取り直した写しの方が古ければ、持っている方を残す
    expect(decideOnRestore({ phase: "in", call: answered }, ringing, USER, NOTHING_CLOSED)).toEqual(
      { do: "update", call: answered },
    );
  });

  test("通話が何も無ければ、出していた画面を片付ける", () => {
    expect(decideOnRestore(IDLE, null, LIVING, NOTHING_CLOSED).do).toBe("ignore");
    expect(
      decideOnRestore({ phase: "incoming", call: ringing }, null, LIVING, NOTHING_CLOSED),
    ).toEqual({ do: "finish", call: ringing, note: NOTE.ringOver });
    expect(decideOnRestore({ phase: "in", call: answered }, null, LIVING, NOTHING_CLOSED)).toEqual({
      do: "finish",
      call: answered,
      note: NOTE.callOver,
    });
  });

  test("返事を待っている途中は、その返事に任せる", () => {
    expect(decideOnRestore({ phase: "starting" }, answered, USER, NOTHING_CLOSED).do).toBe(
      "ignore",
    );
    expect(
      decideOnRestore({ phase: "joining", call: ringing }, null, LIVING, NOTHING_CLOSED).do,
    ).toBe("ignore");
  });

  test("鳴っている間に、ほかの画面が出ていたら、黙って片付ける", () => {
    expect(
      decideOnRestore({ phase: "incoming", call: ringing }, answered, LIVING, NOTHING_CLOSED),
    ).toEqual({ do: "finish", call: answered, note: null });
  });
});

describe("終わった知らせ", () => {
  const note = (call: Parameters<typeof endNoteOf>[0], me: typeof USER) => {
    const self = selfIn(call, me);
    if (self === null) throw new Error("自分がいない");
    return endNoteOf(call, self).text;
  };

  test("かけた側には、相手がどうしたかを言う", () => {
    expect(note(ended(ringing, "no_answer"), USER)).toBe("リビングは、出ませんでした。");
    const two = makeCall({ caller: USER, callees: [LIVING, STUDY] });
    expect(note(ended(two, "no_answer"), USER)).toBe("どの部屋も、出ませんでした。");
    expect(note(ended(two, "declined"), USER)).toBe("どの部屋も、いまは出られないそうです。");
    expect(note(ended(answered, "hung_up"), USER)).toBe("通話が終わりました。");
  });

  test("受ける側には、呼び出しがどうなったかを言う", () => {
    expect(note(ended(ringing, "cancelled"), LIVING)).toBe("呼び出しは、取り消されました。");
    expect(note(ended(ringing, "no_answer"), LIVING)).toBe("呼び出しが終わりました。");
    expect(note(ended(answered, "hung_up"), LIVING)).toBe("通話が終わりました。");
  });

  test("放送は、放送として言う", () => {
    const broadcast = makeCall({
      kind: "broadcast",
      caller: KITCHEN,
      callees: [{ ...LIVING, state: "joined", autoJoin: true }],
    });
    expect(note(ended(broadcast, "hung_up"), LIVING)).toBe("放送が終わりました。");
    expect(note(ended(broadcast, "hung_up"), KITCHEN)).toBe("放送が終わりました。");
  });

  test("失敗は、失敗として言う", () => {
    const failed = endNoteOf(ended(ringing, "failed"), selfIn(ringing, USER) ?? never());
    expect(failed).toEqual(NOTE.failed);
  });
});

function never(): never {
  throw new Error("ここには来ない");
}
