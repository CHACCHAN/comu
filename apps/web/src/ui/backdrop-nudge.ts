import { type RefObject, useEffect, useRef } from "react";

/**
 * 画面の枠の中身が、送らずに替わった時（行き先を替えた・一覧が届いた・行が増えた・知らせが出た）に、
 * 枠の中の透明なガラスへ「後ろを撮り直す」と知らせる。画面の枠（`AppShell`・`WebShell`）の根に付ける。
 *
 * 透明なガラス（ボタン・行き先の帯・レンズ）は、ライブラリが、ページを自分で描いた絵を、後ろとして曲げて見せる。
 * その絵は、ガラスを中に持つ箱が送られた時（その箱に `scroll` が来た時）にだけ、撮り直す（毎コマ撮り直す `live` は重い）。
 * 撮り直さないと、前の並びの字（行が増える前に、そこにあった見出しなど）が、ガラスの中に、うっすら残る。
 * そこで、枠に、作り物の `scroll` を送る。続けて変わる間は、落ち着いてから 1 度だけ。
 * ガラスの部品の中の変わり方（選んだ印・言葉・数の札）は、ライブラリが自分で見るので、数えない。
 *
 * ガラスが持つ絵は 2 つある: 後ろの絵（曲げて見せる）と、縁に映る、まわりの絵。後ろの絵は、ガラスを中に持つ箱の
 * `scroll` で撮り直す（`liquid-glass/glass-layer.tsx` の `onScroll`）。まわりの絵は、それでは撮り直さないので、
 * ガラスの 1 つずつに、ライブラリの決めた合図 `glass-measure`（「測り直して、描き直す」）も送る。
 */
export function useBackdropNudge<T extends HTMLElement>(): RefObject<T | null> {
  const frame = useRef<T>(null);
  useEffect(() => {
    const root = frame.current;
    if (!root) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const inGlass = (node: Node) =>
      (node instanceof Element ? node : node.parentElement)?.closest("[data-glass-host]") != null;
    const watch = new MutationObserver((changes) => {
      if (changes.every((change) => inGlass(change.target))) return;
      clearTimeout(timer);
      // 中身が出直す動き（フェード）が済んでから
      timer = setTimeout(() => nudge(root), 350);
    });
    watch.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      clearTimeout(timer);
      watch.disconnect();
    };
  }, []);
  return frame;
}

function nudge(root: HTMLElement): void {
  root.dispatchEvent(new Event("scroll"));
  for (const glass of root.querySelectorAll("[data-glass-host]"))
    glass.dispatchEvent(new Event("glass-measure"));
}
