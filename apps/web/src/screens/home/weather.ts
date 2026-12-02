// 天気の番号（WMO の天気コード。api が、Home Assistant の天気の言葉から直して渡す）を、画面の言葉と絵の種類に直す。
import { WEEKDAYS } from "../../time";

/** 絵の種類。 */
export type Sky = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "thunder";

const SKIES: Record<number, [sky: Sky, label: string]> = {
  0: ["clear", "快晴"],
  1: ["clear", "晴れ"],
  2: ["partly", "晴れ時々くもり"],
  3: ["cloudy", "くもり"],
  45: ["fog", "霧"],
  48: ["fog", "霧"],
  51: ["drizzle", "弱い霧雨"],
  53: ["drizzle", "霧雨"],
  55: ["drizzle", "霧雨"],
  56: ["drizzle", "冷たい霧雨"],
  57: ["drizzle", "冷たい霧雨"],
  61: ["rain", "弱い雨"],
  63: ["rain", "雨"],
  65: ["rain", "強い雨"],
  66: ["rain", "冷たい雨"],
  67: ["rain", "冷たい雨"],
  71: ["snow", "弱い雪"],
  73: ["snow", "雪"],
  75: ["snow", "大雪"],
  77: ["snow", "雪"],
  80: ["rain", "にわか雨"],
  81: ["rain", "にわか雨"],
  82: ["rain", "激しいにわか雨"],
  85: ["snow", "にわか雪"],
  86: ["snow", "強いにわか雪"],
  95: ["thunder", "雷雨"],
  96: ["thunder", "雷雨（ひょう）"],
  99: ["thunder", "雷雨（ひょう）"],
};

/** 天気の番号から、絵の種類と言葉。知らない番号は、くもりの絵で「—」。 */
export function skyOf(code: number): { sky: Sky; label: string } {
  const [sky, label] = SKIES[code] ?? ["cloudy", "—"];
  return { sky, label };
}

/** 気温を、整数の「15°」にする（-0 は 0）。 */
export function degrees(value: number): string {
  return `${Math.round(value) || 0}°`;
}

/** 予報の日付（YYYY-MM-DD）を、きょうから数えた言葉にする: 「きょう」「あす」、その先は「12/1（火）」。 */
export function dayLabel(date: string, index: number): string {
  if (index === 0) return "きょう";
  if (index === 1) return "あす";
  const [, month, day] = date.split("-").map(Number);
  const when = new Date(`${date}T00:00:00`);
  if (month === undefined || day === undefined || Number.isNaN(when.getTime())) return date;
  return `${month}/${day}（${WEEKDAYS[when.getDay()]}）`;
}

/** ホームの小さな予報の日: 「きょう」「あす」「あさって」。その先は `dayLabel` と同じ。短く、声に出して通じる言い方。 */
export function nearDayLabel(date: string, index: number): string {
  return index === 2 ? "あさって" : dayLabel(date, index);
}

/** いまの、日本の時計の「2026-11-29T06」。予報の時刻（日本の時計の `2026-11-29T06:00`）と、字のまま比べる。 */
export function japanHourKey(now: number): string {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 13);
}

/** その日（YYYY-MM-DD）の、時間ごとの予報。過ぎた時間は、出さない（`nowKey` は `japanHourKey`）。 */
export function hoursOf<T extends { time: string }>(hours: T[], date: string, nowKey: string): T[] {
  return hours.filter(
    (hour) => hour.time.startsWith(`${date}T`) && hour.time.slice(0, 13) >= nowKey,
  );
}

/** 気温の棒の高さ（%）。その日のいちばん低い時が 10、高い時が 68（上に、数字を書く分を空ける）。 */
export function barOf(value: number, all: number[]): number {
  const low = Math.min(...all);
  const high = Math.max(...all);
  if (!(high > low)) return 39;
  return Math.round(10 + ((value - low) / (high - low)) * 58);
}

/** 「06:30」を「6:30」に。 */
export function clockText(clock: string): string {
  return clock.replace(/^0/, "");
}
