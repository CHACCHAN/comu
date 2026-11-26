import { useSyncExternalStore } from "react";

/** 横に面を出したままにできる広さ（Tailwind の `lg` と同じ）。 */
const WIDE = "(min-width: 64rem)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * 広い画面（壁のタブレット・パソコン）か。広ければ、「いまの様子」を横に出したままにする。
 * 見た目を変えるだけなら CSS（`lg:`）で足りる。同じ物を 2 か所に描かないために、どちらに描くかを決める時に使う。
 */
export function useWide(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
}
