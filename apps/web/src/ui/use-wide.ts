import { useSyncExternalStore } from "react";

/** 横に面を出したままにできる広さ（Tailwind の `lg` と同じ）。 */
const WIDE = "(min-width: 64rem)";
/** ホームの配置を、送らずに 1 画面に収められる広さ（横にしたタブレット・パソコン）。背の低い画面は、入れない。 */
/** 下のタブになる狭さ（Tailwind の `md`＝48rem より狭い）。 */
const NARROW = "(max-width: 47.99rem)";
const ROOMY = "(min-width: 64rem) and (min-height: 36rem)";

function useMedia(media: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(media);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(media).matches,
  );
}

/** レールを出さず、下のタブで行き先を選ぶ狭さか（Tailwind の `md` より狭い。`AppShell` と同じ境目）。 */
export function useNarrow(): boolean {
  return useMedia(NARROW);
}

/**
 * 広い画面（壁のタブレット・パソコン）か。広ければ、「いまの様子」を横に出したままにする。
 * 見た目を変えるだけなら CSS（`lg:`）で足りる。同じ物を 2 か所に描かないために、どちらに描くかを決める時に使う。
 */
export function useWide(): boolean {
  return useMedia(WIDE);
}

/** ホームの配置を、見えている広さにぴったり収められる画面か。収められない画面では、縦に積む。 */
export function useRoomy(): boolean {
  return useMedia(ROOMY);
}
