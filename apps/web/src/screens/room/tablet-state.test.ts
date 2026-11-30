import { expect, test } from "bun:test";
import { callReasonOf, canSoundOf, offlineSinceShort, tabletStateOf } from "./tablet-state";

test("この端末は、ほかの様子より先に「この端末」。サーバーと切れている間は、古い様子を言わない", () => {
  expect(
    tabletStateOf({ self: true, presence: "online", activity: "talking", lost: false }),
  ).toEqual({ kind: "self" });
  expect(
    tabletStateOf({ self: false, presence: "online", activity: "talking", lost: true }),
  ).toEqual({ kind: "unknown" });
});

test("通話の途中は、していることを言い、呼べない。音は鳴らせる", () => {
  const state = tabletStateOf({
    self: false,
    presence: "online",
    activity: "talking",
    lost: false,
  });
  expect(state).toEqual({ kind: "activity", activity: "talking" });
  expect(callReasonOf(state)).toBe("終わると、呼べます");
  expect(canSoundOf(state)).toBe(true);
});

test("つながっていれば呼べる。つながっていなければ、理由を言い、音も鳴らせない。聞いている途中は、何も言わない", () => {
  const callable = tabletStateOf({ self: false, presence: "online", activity: null, lost: false });
  expect(callable).toEqual({ kind: "callable" });
  expect(callReasonOf(callable)).toBeNull();
  const offline = tabletStateOf({ self: false, presence: "offline", activity: null, lost: false });
  expect(callReasonOf(offline)).toBe("つながると、呼べます");
  expect(canSoundOf(offline)).toBe(false);
  const waiting = tabletStateOf({ self: false, presence: "unknown", activity: null, lost: false });
  expect(waiting).toEqual({ kind: "waiting" });
  expect(callReasonOf(waiting)).toBeNull();
  expect(canSoundOf(waiting)).toBe(false);
});

test("つながらなくなった時は、今日なら時刻、それより前は日で言う。1 度もつながっていなければ言わない", () => {
  const now = new Date(2026, 10, 30, 19, 42).getTime();
  expect(offlineSinceShort(new Date(2026, 10, 30, 18, 40).toISOString(), now)).toBe("18:40 から");
  expect(offlineSinceShort(new Date(2026, 10, 30, 7, 5).toISOString(), now)).toBe("7:05 から");
  expect(offlineSinceShort(new Date(2026, 10, 29, 22, 0).toISOString(), now)).toBe("昨日から");
  expect(offlineSinceShort(new Date(2026, 10, 26, 12, 0).toISOString(), now)).toBe("4 日前から");
  expect(offlineSinceShort(new Date(2026, 9, 2, 12, 0).toISOString(), now)).toBe("10月2日から");
  expect(offlineSinceShort(null, now)).toBeNull();
});
