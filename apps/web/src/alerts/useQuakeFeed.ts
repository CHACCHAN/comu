import { type HomeAlert, quakeIdOf, quakeSettingsOf, toAlert } from "@comu/shared";
import { useEffect, useLayoutEffect, useRef } from "react";
import { relayQuake, useHome, useMe, useQuakeSource } from "../queries";
import { createQuakeFeed } from "./feed";

/**
 * タブレット（端末トークンの画面）が、P2P地震情報に直につなぐ（利用者が決めた。2026-12-02）。
 * - 受けた物は、家の設定（ホームの設定）で絞って、すぐ自分の画面に出す（`onAlert`）
 * - 知らせになりうる物（緊急地震速報・地震情報）は、api にも渡す。api が、同じ物を 1 度だけにして、
 *   つなげなかったタブレットへ配る（自分にも戻って来るが、出している物と同じなので、`onAlert` の側で捨てる）
 * - 人の画面（スマホ・パソコン）は、つながない。管理者が「受けない」にしている間も、つながない（家の外へ出ない）
 */
export function useQuakeFeed(onAlert: (alert: HomeAlert) => void): void {
  const isDevice = useMe().data?.kind === "device";
  const url = useQuakeSource(isDevice).data ?? null;
  const settings = useHome(isDevice).data?.settings;
  // つないだままにして、届いた時に、いまの設定と出し方を使う（設定が変わるたびに、つなぎ直さない）
  const latest = useRef({ onAlert, settings });
  useLayoutEffect(() => {
    latest.current = { onAlert, settings };
  });

  useEffect(() => {
    if (!isDevice || url === null) return;
    const feed = createQuakeFeed({
      url,
      onMessage: (raw) => {
        // 多くは、関わりのない物（各地域のピア数など）。api にも渡さない
        if (quakeIdOf(raw) === null) return;
        const { onAlert: show, settings: now } = latest.current;
        const alert = now === undefined ? null : toAlert(raw, quakeSettingsOf(now));
        if (alert !== null) show(alert);
        // api に届かなくても、自分の画面には出ている。ほかのタブレットは、自分でつないでいれば受ける
        relayQuake(raw).catch(() => {});
      },
    });
    feed.open();
    return () => feed.close();
  }, [isDevice, url]);
}
