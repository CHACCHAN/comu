import { useLayoutEffect } from "react";

/** 画面の側。キオスク（`/kiosk`。壁のタブレット）か、クライアント（`/ui`。スマホ・パソコン）。 */
export type Side = "kiosk" | "client";

/**
 * 側の印（`html[data-side]`）を、最初の描画の前に付ける。見た目は、どちらの側も Liquid Glass の形で、
 * 側で違うのは大きさだけ（`src/glass.css` と、`client:`・`kiosk:` の class）。印は外さない（`index.html` も、道を見て付けている）。
 */
export function useSideMark(side: Side): void {
  useLayoutEffect(() => {
    document.documentElement.dataset.side = side;
  }, [side]);
}
