import { expect, test } from "bun:test";
import { DEFAULT_HOME_LAYOUT, type HomeLayout, homeLayoutProblem } from "@comu/shared";
import {
  addWidget,
  moveWidget,
  placeText,
  removeWidget,
  resizeWidget,
  sameLayout,
} from "./home-layout";

const of = (layout: HomeLayout | null, kind: string) => {
  const widget = layout?.find((candidate) => candidate.kind === kind);
  return widget && { x: widget.x, y: widget.y, w: widget.w, h: widget.h };
};

/** 左に時計（4×3）、右に写真（4×3）、間と下は空いている。 */
const LOOSE: HomeLayout = [
  { kind: "clock", x: 0, y: 0, w: 4, h: 3 },
  { kind: "photos", x: 8, y: 0, w: 4, h: 3 },
];

test("空いている所へは、そのまま動く。はみ出す分は、端で止まる", () => {
  expect(of(moveWidget(LOOSE, "clock", 2, 4), "clock")).toEqual({ x: 2, y: 4, w: 4, h: 3 });
  expect(of(moveWidget(LOOSE, "clock", -3, 99), "clock")).toEqual({ x: 0, y: 5, w: 4, h: 3 });
});

test("ほかの物の上へ動かすと、場所と大きさが入れ替わる", () => {
  // 初めの配置は、ます目を使い切っている。時計（左上）を、写真（中央の上）の上へ
  const swapped = moveWidget(DEFAULT_HOME_LAYOUT, "clock", 5, 1);
  expect(of(swapped, "clock")).toEqual({ x: 4, y: 0, w: 5, h: 5 });
  expect(of(swapped, "photos")).toEqual({ x: 0, y: 0, w: 4, h: 3 });
  expect(homeLayoutProblem(swapped ?? [])).toBeNull();
});

test("入れ替えると小さすぎる時は、動かせない", () => {
  const layout: HomeLayout = [
    { kind: "photos", x: 0, y: 0, w: 2, h: 2 },
    { kind: "now", x: 4, y: 0, w: 3, h: 3 },
  ];
  // 「いまの様子」は、2×2 には入らない
  expect(moveWidget(layout, "photos", 4, 0)).toBeNull();
});

test("大きくすると、右や下の物が、その分だけ縮む", () => {
  // 時計（0,0 4×3）を右へ 2 ます → 写真（4,0 5×5）の左が 2 ます縮む
  const wider = resizeWidget(DEFAULT_HOME_LAYOUT, "clock", 6, 3);
  expect(of(wider, "clock")).toEqual({ x: 0, y: 0, w: 6, h: 3 });
  expect(of(wider, "photos")).toEqual({ x: 6, y: 0, w: 3, h: 5 });
  // 時計を下へ 1 ます → 天気予報（0,3 4×5）の上が 1 ます縮む
  const taller = resizeWidget(DEFAULT_HOME_LAYOUT, "clock", 4, 4);
  expect(of(taller, "weather")).toEqual({ x: 0, y: 4, w: 4, h: 4 });
  expect(homeLayoutProblem(taller ?? [])).toBeNull();
});

test("隣を、これより縮められない時は、大きくできない", () => {
  // 写真は幅 2 まで。時計を幅 8 にすると、写真（4〜8）は幅 1 になってしまう
  expect(resizeWidget(DEFAULT_HOME_LAYOUT, "clock", 8, 3)).toBeNull();
});

test("小さすぎ・はみ出しは、端で止まる", () => {
  expect(of(resizeWidget(LOOSE, "clock", 1, 1), "clock")).toEqual({ x: 0, y: 0, w: 3, h: 2 });
  expect(of(resizeWidget(LOOSE, "photos", 99, 99), "photos")).toEqual({ x: 8, y: 0, w: 4, h: 8 });
});

test("外した物は、空いている所へ、入るだけ大きく戻る", () => {
  const without = removeWidget(DEFAULT_HOME_LAYOUT, "weather");
  expect(of(without, "weather")).toBeUndefined();
  // 天気予報のあった所（0,3 4×5）が空いている
  expect(of(addWidget(without, "weather"), "weather")).toEqual({ x: 0, y: 3, w: 4, h: 5 });
  // もう置いてある物・空きが無い時は、置けない
  expect(addWidget(DEFAULT_HOME_LAYOUT, "weather")).toBeNull();
  const full: HomeLayout = [{ kind: "now", x: 0, y: 0, w: 12, h: 8 }];
  expect(addWidget(full, "clock")).toBeNull();
});

test("同じ配置かどうかは、並びの順に関わらない", () => {
  expect(sameLayout(DEFAULT_HOME_LAYOUT, [...DEFAULT_HOME_LAYOUT].reverse())).toBe(true);
  expect(sameLayout(DEFAULT_HOME_LAYOUT, removeWidget(DEFAULT_HOME_LAYOUT, "now"))).toBe(false);
});

test("場所を、言葉にする", () => {
  expect(placeText({ kind: "weather", x: 0, y: 3, w: 4, h: 5 })).toBe(
    "左から 1・上から 4、幅 4・高さ 5",
  );
});
