import { expect, test } from "bun:test";
import type { CarState } from "@comu/shared";
import {
  advance,
  cosine,
  fail,
  INITIAL_PROGRESS,
  type JudgeReference,
  judge,
  type Progress,
} from "./judge";

const MODEL = "testdata/tiny.onnx";

/** 角度（度）の向きの、長さ 1 のベクトル。cos は、角度の差の cos になる。 */
function at(degrees: number): number[] {
  const radians = (degrees * Math.PI) / 180;
  return [Math.cos(radians), Math.sin(radians)];
}

function reference(label: "home" | "away", degrees: number, modelName = MODEL): JudgeReference {
  return { label, embedding: at(degrees), modelName };
}

function decide(degrees: number, references: JudgeReference[], previous: CarState = "unknown") {
  return judge({ embedding: at(degrees), modelName: MODEL, references, previous });
}

test("cos: 同じ向きは 1、直角は 0。長さの違う物は比べない", () => {
  expect(cosine(at(0), at(0))).toBeCloseTo(1);
  expect(cosine(at(0), at(90))).toBeCloseTo(0);
  expect(cosine([1, 0], [1, 0, 0])).toBeNull();
  expect(cosine([], [])).toBeNull();
});

test("近い方の見本の種類になる。近さは、その種類の見本のうち、いちばん近い物", () => {
  const references = [reference("home", 0), reference("home", 20), reference("away", 60)];
  const near = decide(18, references);
  expect(near.state).toBe("home");
  expect(near.homeScore).toBeCloseTo(Math.cos((2 * Math.PI) / 180));
  expect(near.awayScore).toBeCloseTo(Math.cos((42 * Math.PI) / 180));
  expect(decide(55, references).state).toBe("away");
});

test("どちらかの種類の見本が無ければ、分からない", () => {
  expect(decide(0, [])).toEqual({ state: "unknown", homeScore: null, awayScore: null });
  const onlyHome = decide(0, [reference("home", 0)]);
  expect(onlyHome.state).toBe("unknown");
  expect(onlyHome.homeScore).toBeCloseTo(1);
  expect(onlyHome.awayScore).toBeNull();
});

test("どの見本とも似ていなければ、分からない（カメラが動いた・覆われた）", () => {
  const references = [reference("home", 0), reference("away", 20)];
  // いちばん近い見本とも 70 度 → cos は 0.34
  expect(decide(90, references).state).toBe("unknown");
  // 59 度 → cos は 0.515。足りる
  expect(decide(-59, references).state).toBe("home");
});

test("差が小さすぎる時は、前の様子のまま", () => {
  const references = [reference("home", 0), reference("away", 20)];
  // 真ん中（どちらとも 10 度）
  expect(decide(10, references, "home").state).toBe("home");
  expect(decide(10, references, "away").state).toBe("away");
  expect(decide(10, references, "unknown").state).toBe("unknown");
  // 少し寄れば、決まる
  expect(decide(7, references, "away").state).toBe("home");
});

test("モデルの違う見本と、長さの違う見本は、使わない", () => {
  const verdict = decide(0, [
    reference("home", 0, "other/model.onnx"),
    reference("away", 40),
    { label: "home", embedding: [1, 0, 0], modelName: MODEL },
  ]);
  expect(verdict.state).toBe("unknown");
  expect(verdict.homeScore).toBeNull();
});

test("様子は、いまと違う答えが 2 回続いた時に変わる", () => {
  const t1 = new Date("2026-12-13T08:00:00Z");
  const t2 = new Date("2026-12-13T08:01:00Z");
  let progress: Progress = INITIAL_PROGRESS;
  progress = advance(progress, "home", t1);
  expect(progress).toMatchObject({ state: "unknown", pendingState: "home", pendingCount: 1 });
  progress = advance(progress, "home", t2);
  expect(progress).toEqual({
    state: "home",
    stateSince: t2,
    pendingState: null,
    pendingCount: 0,
    failCount: 0,
  });
  // 1 枚だけの見間違いでは、変わらない
  progress = advance(progress, "away", new Date("2026-12-13T08:02:00Z"));
  expect(progress).toMatchObject({ state: "home", stateSince: t2, pendingState: "away" });
  progress = advance(progress, "home", new Date("2026-12-13T08:03:00Z"));
  expect(progress).toMatchObject({ state: "home", stateSince: t2, pendingState: null });
  // 違う答えが、入れ替わりで来ても、続いていなければ変わらない
  progress = advance(progress, "away", new Date("2026-12-13T08:04:00Z"));
  progress = advance(progress, "unknown", new Date("2026-12-13T08:05:00Z"));
  expect(progress).toMatchObject({ state: "home", pendingState: "unknown", pendingCount: 1 });
  progress = advance(progress, "unknown", new Date("2026-12-13T08:06:00Z"));
  expect(progress).toMatchObject({ state: "unknown", stateSince: null });
});

test("絵を取れないのが 3 回続いたら、分からないにする。取れたら、数え直す", () => {
  const since = new Date("2026-12-13T08:00:00Z");
  const home: Progress = { ...INITIAL_PROGRESS, state: "home", stateSince: since };
  let progress = fail(fail(home));
  expect(progress).toMatchObject({ state: "home", stateSince: since, failCount: 2 });
  expect(advance(progress, "home", new Date()).failCount).toBe(0);
  progress = fail(progress);
  expect(progress).toMatchObject({ state: "unknown", stateSince: null, failCount: 3 });
  expect(fail(progress)).toMatchObject({ state: "unknown", failCount: 4 });
});
