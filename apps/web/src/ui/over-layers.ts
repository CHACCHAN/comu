import { bindPersistentLayer } from "@ui-sdk/core";
import { type RefObject, useEffect } from "react";

/**
 * 自分で開く、画面をおおう物（`<dialog>` の `showModal()`。通話の画面・緊急地震速報）を、
 * ライブラリのダイアログ（`Dialog`＝UI SDK の層）より上の物として、UI SDK に知らせる。
 *
 * 知らせないと、`Dialog` が開いている時に、その上に出た画面を押すと、UI SDK は「ダイアログの外を押した」と見て、
 * ダイアログを閉じ、押した事そのものは捨てる（「出る」「閉じる」が、1 度目は効かない）。
 * 知らせておくと、中を押しても、下のダイアログは閉じず、後から開いたダイアログの下にも隠れない。
 * 出ている間だけ効く（消える時に、元に戻す）。
 */
export function useOverLayers(ref: RefObject<Element | null>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return bindPersistentLayer(element);
  }, [ref]);
}
