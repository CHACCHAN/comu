// 照明・スイッチ 1 つを、点ける・消す働き（キオスクのカードと、クライアントの行が、同じ物を使う）。
import type { Switch } from "@comu/shared";
import { useTurnSwitch } from "../../queries";
import { useConnectionLost } from "../../realtime/RealtimeProvider";
import { SWITCH_WORDS } from "../../status-words";
import {
  canTurnOf,
  type SwitchState,
  switchReasonOf,
  switchStateOf,
  switchWordOf,
} from "./switch-state";

export type SwitchControl = {
  state: SwitchState;
  /** いまの様子の 1 言（「点いている」「使えない」…）。 */
  word: string;
  /** 押せない訳（短い 1 行）。 */
  reason: string | undefined;
  /** ボタンの言葉。押すと何が起きるか（「消す」）。返事を待っている間は「消しています」。 */
  verb: string;
  /** 読み上げのボタンの名前（「「リビングの照明」を消す」）。返事を待っている間も、押した時の名前のまま。 */
  label: string;
  /** 押してから、返事が来るまで。 */
  pending: boolean;
  /** 押せるか（返事を待っている間は、`pending` が押せなくする）。 */
  enabled: boolean;
  /** うまくいかなかった訳（次に押すまで出す）。 */
  failure: unknown;
  toggle: () => void;
};

/**
 * 1 つの照明・スイッチの、様子・ボタンの言葉・押した時の働き。
 * 先回りして様子を変えない: 押すと、ボタンが待つ形（くるくると「消しています」）になり、HA が受け取った返事で、様子が変わる。
 */
export function useSwitchControl(item: Switch): SwitchControl {
  const lost = useConnectionLost();
  const turn = useTurnSwitch();
  const state = switchStateOf(item, lost);
  const words = SWITCH_WORDS[item.kind];
  // 待っている間は、押した時に頼んだ向き。ほかの時は、いまの逆
  const next = turn.isPending ? (turn.variables?.on ?? !item.on) : !item.on;
  const action = next ? words.turnOn : words.turnOff;
  return {
    state,
    word: switchWordOf(item, state),
    reason: switchReasonOf(state),
    verb: turn.isPending ? (next ? words.turningOn : words.turningOff) : action,
    label: `「${item.name}」を${action}`,
    pending: turn.isPending,
    enabled: canTurnOf(state),
    failure: turn.isError ? turn.error : null,
    toggle: () => turn.mutate({ id: item.id, on: next }),
  };
}
