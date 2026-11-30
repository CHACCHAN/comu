// 地震の知らせを、画面の言葉にする所。
import { type HomeAlert, quakeScaleWord } from "@comu/shared";

export type EewAlert = Extract<HomeAlert, { kind: "eew" }>;
export type QuakeAlert = Extract<HomeAlert, { kind: "quake" }>;

/** 震度（「震度 5 弱」）。分からない数は null。 */
export function scaleText(scale: number): string | null {
  const word = quakeScaleWord(scale);
  return word === null ? null : `震度 ${word}`;
}

/**
 * 予想される震度の幅を、言葉にする: 「震度 5 弱」「震度 4 から 5 弱」「震度 5 弱 程度以上」。
 * 上限の 99 は「〜程度以上」。どちらも分からなければ null。
 */
export function scaleRangeText(from: number, to: number): string | null {
  const low = scaleText(from);
  if (low === null) return scaleText(to);
  if (to === 99) return `${low} 程度以上`;
  const high = quakeScaleWord(to);
  return high === null || to === from ? low : `${low} から ${high}`;
}

const TSUNAMI: Record<QuakeAlert["tsunami"], string | null> = {
  none: "この地震による津波の心配は、ありません。",
  unknown: null,
  checking: "津波があるかは、調べている所です。",
  slight: "海面が少し変わるかもしれませんが、被害の心配はありません。",
  watch: "津波注意報が出ています。海や川から離れてください。",
  warning: "津波の予報が出ています。テレビやラジオで、確かめてください。",
};

/** 津波についての 1 行。分からない時は null。 */
export function tsunamiText(tsunami: QuakeAlert["tsunami"]): string | null {
  return TSUNAMI[tsunami];
}

/**
 * 津波の 1 行の、出し方: `safe` は安心してよい（丸の印）、`check` は調べている所、`warn` は海から離れる（赤）。
 * 分からない時は null（1 行そのものを出さない）。
 */
export function tsunamiTone(tsunami: QuakeAlert["tsunami"]): "safe" | "check" | "warn" | null {
  switch (tsunami) {
    case "none":
    case "slight":
      return "safe";
    case "checking":
      return "check";
    case "watch":
    case "warning":
      return "warn";
    case "unknown":
      return null;
  }
}

/** 地震情報の 1 行目: いつ・どこで（「21 時 28 分ごろ、和歌山県北部で地震がありました」）。 */
export function quakeHeadline(alert: QuakeAlert): string {
  const at = new Date(alert.occurredAt);
  const when = `${at.getHours()} 時 ${at.getMinutes()} 分ごろ`;
  return alert.hypocenter === null
    ? `${when}、地震がありました`
    : `${when}、${alert.hypocenter}で地震がありました`;
}

/** 地震情報の 2 行目: 震度と大きさ（「千葉は 震度 3・最大 震度 4・マグニチュード 4.3」）。 */
export function quakeDetail(alert: QuakeAlert): string {
  const parts: string[] = [];
  const local = alert.localScale === null ? null : scaleText(alert.localScale);
  if (local !== null && alert.localName !== null) parts.push(`${alert.localName}は ${local}`);
  const max = scaleText(alert.maxScale);
  if (max !== null) parts.push(`最大 ${max}`);
  if (alert.magnitude !== null) parts.push(`マグニチュード ${alert.magnitude.toFixed(1)}`);
  return parts.join("・");
}
