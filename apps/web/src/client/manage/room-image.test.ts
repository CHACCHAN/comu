import { expect, test } from "bun:test";
import { fitWithin } from "./room-image";

test("大きい画像は、縦横の比を保って、長い辺を上限に合わせる", () => {
  expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
  expect(fitWithin(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 });
  expect(fitWithin(1280, 1280, 1280)).toEqual({ width: 1280, height: 1280 });
});

test("小さい画像は、引き伸ばさない", () => {
  expect(fitWithin(640, 480, 1280)).toEqual({ width: 640, height: 480 });
});

test("とても細長い画像でも、辺は 1px より小さくならない", () => {
  expect(fitWithin(20000, 2, 1280)).toEqual({ width: 1280, height: 1 });
});
