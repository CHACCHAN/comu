import type { Car, CarState } from "@comu/shared";
import { useCar } from "../queries";
import { STATUS_WORDS } from "../status-words";

/** 車の様子の 1 言（「ある」「ない」「分からない」）。どの画面でも、同じ言葉。 */
export function carWordOf(state: CarState): string {
  if (state === "home") return STATUS_WORDS.carHome;
  if (state === "away") return STATUS_WORDS.carAway;
  return STATUS_WORDS.unknown;
}

/** 様子の灯り。ある＝点いている、ない＝消えている、分からない＝うすい。色だけにせず、言葉も添える。 */
export const CAR_LAMP = { home: "lit", away: "off", unknown: "dim" } as const;

/**
 * いまの様子になった時を、短く言う（「18:40 から」「昨日から」「3 日前から」）。分からない時・まだ決まっていない時は null。
 */
export function carSinceShort(car: Car, now: number = Date.now()): string | null {
  if (car.state === "unknown" || car.since === null) return null;
  const then = Date.parse(car.since);
  if (Number.isNaN(then)) return null;
  const at = new Date(then);
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  if (days <= 0) return `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")} から`;
  if (days === 1) return "昨日から";
  if (days < 7) return `${days} 日前から`;
  return `${at.getMonth() + 1}月${at.getDate()}日から`;
}

const DAY = 24 * 60 * 60_000;

function startOfDay(time: number): number {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/**
 * 画面に出す、車の様子。出すのは、api が絵の特徴を取れ（`enabled`）、見張っている（`watching`。カメラと見本がそろっている）間だけ。
 * それ以外は null（画面は、車の事を何も出さない）。
 */
export function useCarStatus(): Car | null {
  const car = useCar().data;
  return car?.enabled && car.watching ? car : null;
}
