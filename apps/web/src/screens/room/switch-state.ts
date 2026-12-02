// 照明・スイッチ 1 つの、いまの様子の決め方（キオスクの部屋の面のカードも、クライアントの部屋の面の行も、同じ決め方）。
// React にも、ブラウザにも頼らない。
import type { Switch, SwitchUnavailableReason } from "@comu/shared";
import { STATUS_WORDS, SWITCH_WORDS } from "../../status-words";

/**
 * - `on`・`off`:    点いている・消えている（スイッチは、入っている・切れている）。押して、切り替えられる
 * - `unavailable`: 操作できない（訳は `reason`。HA につながっていない・HA がその物を使えないと言っている）
 * - `unknown`:     サーバーとの合図が切れていて、いまの様子が古いかもしれない
 */
export type SwitchState =
  | { kind: "on" }
  | { kind: "off" }
  | { kind: "unavailable"; reason: SwitchUnavailableReason }
  | { kind: "unknown" };

export function switchStateOf(item: Switch, lost: boolean): SwitchState {
  // 合図が切れている間は、点いているかを言わない（タブレットの「分からない」と同じ）
  if (lost) return { kind: "unknown" };
  if (!item.available) return { kind: "unavailable", reason: item.unavailableReason ?? "entity" };
  return { kind: item.on ? "on" : "off" };
}

/** いまの様子の 1 言（`STATUS_WORDS`・`SWITCH_WORDS`）。 */
export function switchWordOf(item: Pick<Switch, "kind">, state: SwitchState): string {
  switch (state.kind) {
    case "on":
      return SWITCH_WORDS[item.kind].on;
    case "off":
      return SWITCH_WORDS[item.kind].off;
    case "unavailable":
      return STATUS_WORDS.unusable;
    case "unknown":
      return STATUS_WORDS.unknown;
  }
}

/**
 * 押せない訳（短い 1 行）。押せる時と、合図が切れている時（キオスクは下の帯、クライアントは上の帯の下で知らせる）は、言わない。
 */
export function switchReasonOf(state: SwitchState): string | undefined {
  if (state.kind !== "unavailable") return undefined;
  return state.reason === "home_assistant"
    ? "Home Assistant につながっていません"
    : "機器が応答しません";
}

/** 押せるか（点いているか、消えている時だけ）。 */
export function canTurnOf(state: SwitchState): boolean {
  return state.kind === "on" || state.kind === "off";
}
