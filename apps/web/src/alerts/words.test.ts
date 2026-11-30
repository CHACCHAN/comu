import { expect, test } from "bun:test";
import {
  type QuakeAlert,
  quakeDetail,
  quakeHeadline,
  scaleRangeText,
  tsunamiText,
  tsunamiTone,
} from "./words";

test("予想される震度の幅を、言葉にする", () => {
  expect(scaleRangeText(45, 99)).toBe("震度 5 弱 程度以上");
  expect(scaleRangeText(40, 45)).toBe("震度 4 から 5 弱");
  expect(scaleRangeText(50, 50)).toBe("震度 5 強");
  expect(scaleRangeText(60, -1)).toBe("震度 6 強");
  expect(scaleRangeText(-1, 70)).toBe("震度 7");
  expect(scaleRangeText(-1, -1)).toBeNull();
});

const quake = (changes: Partial<QuakeAlert> = {}): QuakeAlert => ({
  kind: "quake",
  id: "quake:1",
  occurredAt: new Date(2026, 10, 28, 21, 28).toISOString(),
  hypocenter: "和歌山県北部",
  magnitude: 4.3,
  maxScale: 40,
  localScale: 30,
  localName: "大阪",
  tsunami: "none",
  ...changes,
});

test("地震情報を、いつ・どこで・どのくらい、の言葉にする", () => {
  expect(quakeHeadline(quake())).toBe("21 時 28 分ごろ、和歌山県北部で地震がありました");
  expect(quakeHeadline(quake({ hypocenter: null }))).toBe("21 時 28 分ごろ、地震がありました");
  expect(quakeDetail(quake())).toBe("大阪は 震度 3・最大 震度 4・マグニチュード 4.3");
  expect(quakeDetail(quake({ localScale: null, localName: null, magnitude: null }))).toBe(
    "最大 震度 4",
  );
  expect(quakeDetail(quake({ maxScale: -1, localScale: null, magnitude: 6 }))).toBe(
    "マグニチュード 6.0",
  );
});

test("津波の言葉。分からない時は、何も言わない", () => {
  expect(tsunamiText("none")).toContain("心配は、ありません");
  expect(tsunamiText("watch")).toContain("津波注意報");
  expect(tsunamiText("unknown")).toBeNull();
});

test("津波の 1 行の出し方。安心してよい時と、海から離れる時を、分けて見せる", () => {
  expect(tsunamiTone("none")).toBe("safe");
  expect(tsunamiTone("slight")).toBe("safe");
  expect(tsunamiTone("checking")).toBe("check");
  expect(tsunamiTone("watch")).toBe("warn");
  expect(tsunamiTone("warning")).toBe("warn");
  expect(tsunamiTone("unknown")).toBeNull();
});
