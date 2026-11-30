import { expect, test } from "bun:test";
import { whenOf } from "./when";

test("きょう・きのうは言葉で、それより前は日付で言う", () => {
  const now = new Date(2026, 11, 1, 9, 30);
  expect(whenOf(new Date(2026, 11, 1, 8, 5).toISOString(), now)).toBe("きょう 8:05");
  expect(whenOf(new Date(2026, 10, 30, 23, 59).toISOString(), now)).toBe("きのう 23:59");
  expect(whenOf(new Date(2026, 10, 28, 14, 0).toISOString(), now)).toBe("11月28日 14:00");
});
