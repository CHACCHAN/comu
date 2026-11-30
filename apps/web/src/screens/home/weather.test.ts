import { expect, test } from "bun:test";
import {
  barOf,
  clockText,
  dayLabel,
  degrees,
  hoursOf,
  japanHourKey,
  nearDayLabel,
  skyOf,
} from "./weather";

test("天気の番号を、言葉と絵の種類に直す。知らない番号でも、止まらない", () => {
  expect(skyOf(0)).toEqual({ sky: "clear", label: "快晴" });
  expect(skyOf(2)).toEqual({ sky: "partly", label: "晴れ時々くもり" });
  expect(skyOf(63)).toEqual({ sky: "rain", label: "雨" });
  expect(skyOf(75)).toEqual({ sky: "snow", label: "大雪" });
  expect(skyOf(95).sky).toBe("thunder");
  expect(skyOf(1234)).toEqual({ sky: "cloudy", label: "—" });
});

test("気温は整数にする。-0 とは言わない", () => {
  expect(degrees(15.2)).toBe("15°");
  expect(degrees(-3.6)).toBe("-4°");
  expect(degrees(-0.2)).toBe("0°");
});

test("予報の日は、きょう・あす、その先は日付と曜日", () => {
  expect(dayLabel("2026-11-28", 0)).toBe("きょう");
  expect(dayLabel("2026-11-29", 1)).toBe("あす");
  expect(dayLabel("2026-12-01", 3)).toBe("12/1（火）");
  expect(dayLabel("こわれた日付", 2)).toBe("こわれた日付");
  // ホームの小さな予報は、あさってまで言葉で
  expect(nearDayLabel("2026-11-30", 2)).toBe("あさって");
  expect(nearDayLabel("2026-11-29", 1)).toBe("あす");
  expect(nearDayLabel("2026-12-01", 3)).toBe("12/1（火）");
});

test("時間ごとの予報: 日本の時計で、その日の、いまから先だけを出す", () => {
  // 2026-11-28 15:30（世界の時計）は、日本では 29 日の 0:30
  const key = japanHourKey(Date.parse("2026-11-28T15:30:00Z"));
  expect(key).toBe("2026-11-29T00");
  const hours = [
    "2026-11-28T23:00",
    "2026-11-29T00:00",
    "2026-11-29T01:00",
    "2026-11-30T00:00",
  ].map((time) => ({ time }));
  expect(hoursOf(hours, "2026-11-29", key).map((hour) => hour.time)).toEqual([
    "2026-11-29T00:00",
    "2026-11-29T01:00",
  ]);
  expect(hoursOf(hours, "2026-11-29", "2026-11-29T01")).toHaveLength(1);
  expect(hoursOf(hours, "2026-11-30", key)).toHaveLength(1);
  // 過ぎた日は、出さない
  expect(hoursOf(hours, "2026-11-28", key)).toEqual([]);
});

test("気温の棒: いちばん低い時が短く、高い時が長い。同じ気温ばかりなら、まん中", () => {
  expect(barOf(5, [5, 10, 15])).toBe(10);
  expect(barOf(15, [5, 10, 15])).toBe(68);
  expect(barOf(10, [5, 10, 15])).toBe(39);
  expect(barOf(8, [8, 8])).toBe(39);
  expect(clockText("06:30")).toBe("6:30");
  expect(clockText("16:28")).toBe("16:28");
});
