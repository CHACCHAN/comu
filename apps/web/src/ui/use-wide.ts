import { useSyncExternalStore } from "react";

/** ホームの配置を、送らずに 1 画面に収められる広さ（横にしたタブレット・パソコン）。背の低い画面は、入れない。 */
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

/** ホームの配置を、見えている広さにぴったり収められる画面か。収められない画面では、縦に積む。 */
export function useRoomy(): boolean {
  return useMedia(ROOMY);
}
