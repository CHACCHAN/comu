import { useEffect } from "react";
import { playUiSound } from "../calls/sounds";

/** 押すと音の鳴る物（`data-pressable` は、ボタンではないが、押すと何かが起きる面）。ラベルは入れない（ラベルを押すと、中の入力にも「押した」が届くので、2 度鳴る）。 */
const PRESSABLE =
  'button, a[href], select, summary, input[type="checkbox"], input[type="radio"], input[type="file"], [role="button"], [data-pressable]';

/**
 * 画面の押せる物（ボタン・タブ・スイッチ・選ぶ欄）を押した時に、小さな音を鳴らす（店の注文のタブレットのように）。
 * 部品ごとには付けず、画面の全部を、ここで 1 度に聞く。押せなくしてある物は、鳴らさない。
 * `enabled` が false の間（通話の途中・端末の設定で切ってある時）は、鳴らさない。通話の途中は、マイクが音を拾うため。
 */
export function useTapSound(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const pressed = event.target.closest(PRESSABLE);
      if (pressed === null || pressed.matches(':disabled, [aria-disabled="true"]')) return;
      playUiSound(pressed.getAttribute("role") === "tab" ? "tab" : "tap");
    };
    // 部品が「押した」を止めても聞けるように、先に（capture で）聞く
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [enabled]);
}
