// 続いている通話を、画面に出す言葉に直す決まり（ongoing.ts）を確かめる。
import { expect, test } from "bun:test";
import { activitiesOf, describeOngoing, joinableBy } from "./ongoing";
import { ended, ID, KITCHEN, LIVING, makeCall, STUDY, USER, withJoiner } from "./testing";

const ringing = makeCall({ caller: KITCHEN, callees: [LIVING, STUDY] });
const talking = makeCall({ caller: KITCHEN, callees: [{ ...LIVING, state: "joined" }] });
const broadcast = makeCall({
  kind: "broadcast",
  caller: USER,
  callees: [
    { ...LIVING, state: "joined" },
    { ...STUDY, state: "joined" },
  ],
});

test("誰が、どことつないでいるかを、1 行で言う", () => {
  expect(describeOngoing(ringing)).toEqual({
    who: "キッチン から リビング・書斎 へ",
    activity: "calling",
  });
  expect(describeOngoing(talking)).toEqual({ who: "キッチン と リビング", activity: "talking" });
  expect(describeOngoing(broadcast)).toEqual({
    who: "田中 みのり さん から リビング・書斎 へ",
    activity: "broadcast",
  });
  // 途中から入った人も、入り直した人も、1 度だけ言う。切った人は、言わない
  const withUser = withJoiner(withJoiner(talking, USER, 1, "left"), USER, 2);
  expect(describeOngoing(withUser).who).toBe("キッチン と リビング と 田中 みのり さん");
  expect(describeOngoing(withJoiner(talking, USER, 1, "left")).who).toBe("キッチン と リビング");
  // 出なかった相手は、通話中の並びに入らない
  const oneAnswered = makeCall({
    caller: KITCHEN,
    callees: [
      { ...LIVING, state: "joined" },
      { ...STUDY, state: "missed" },
    ],
  });
  expect(describeOngoing(oneAnswered).who).toBe("キッチン と リビング");
});

test("途中から入れるのは、始まっている通話だけ。自分が入っている通話・放送・呼び出し中には、入れない", () => {
  expect(joinableBy(talking, STUDY)).toBe("yes");
  expect(joinableBy(talking, USER)).toBe("yes");
  expect(joinableBy(talking, LIVING)).toBe("inside");
  expect(joinableBy(talking, null)).toBe("no");
  expect(joinableBy(ringing, USER)).toBe("no");
  expect(joinableBy(broadcast, KITCHEN)).toBe("no");
  expect(joinableBy(ended(talking, "hung_up"), STUDY)).toBe("no");
  // 出なかった・切った後は、入り直せる。入り直したら、もう入っている
  const missed = makeCall({
    caller: KITCHEN,
    callees: [
      { ...LIVING, state: "joined" },
      { ...STUDY, state: "missed" },
    ],
  });
  expect(joinableBy(missed, STUDY)).toBe("yes");
  expect(joinableBy(withJoiner(missed, STUDY, 1), STUDY)).toBe("inside");
  expect(joinableBy(withJoiner(talking, USER, 1, "left"), USER)).toBe("yes");
  // 呼び出されている最中は、呼び出しの画面で出る
  const stillRinging = makeCall({
    caller: KITCHEN,
    callees: [{ ...LIVING, state: "joined" }, STUDY],
  });
  expect(joinableBy(stillRinging, STUDY)).toBe("no");
});

test("端末・人ごとの、いましていること", () => {
  const other = makeCall({ id: ID.otherCall, caller: USER, callees: [STUDY] });
  const found = activitiesOf([talking, other, ended(broadcast, "hung_up")]);
  expect(Object.fromEntries(found)).toEqual({
    [ID.kitchen]: "talking",
    [ID.living]: "talking",
    [ID.user]: "calling",
    [ID.study]: "calling",
  });
  expect(Object.fromEntries(activitiesOf([broadcast]))).toEqual({
    [ID.user]: "broadcast",
    [ID.living]: "broadcast",
    [ID.study]: "broadcast",
  });
  // 切った人は、何もしていない
  expect(activitiesOf([withJoiner(talking, USER, 1, "left")]).has(ID.user)).toBe(false);
});
