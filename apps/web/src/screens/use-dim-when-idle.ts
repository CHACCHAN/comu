import { useEffect, useState } from "react";
import { useCallView } from "../calls/CallProvider";
import { setDisplayBrightness } from "../screen-brightness";
import { isTabletApp } from "../tablet-app";

/** 触ったと見なす操作。 */
const TOUCHES = ["pointerdown", "keydown", "wheel"] as const;

/** 端末ごとの設定（管理者が「端末の変更」で決める）。 */
export type DimSettings = {
  /** 誰も触らないまま、暗くするまでの秒数。null は、暗くしない。 */
  afterSeconds: number | null;
  /** 暗くした時の明るさ（%）。 */
  brightness: number;
};

/**
 * 壁のタブレットを使っていない間、ディスプレイを暗くする: 明るさを下げ、画面は真っ黒（`DarkScreen`）にする。
 * 画面を本当に消すと、着信を受けられず、触っても点かないので、消さずに暗くする。
 * `dark` の間は、呼ぶ側が `DarkScreen` を出す。触り終わったら `wake` で戻す。
 * 通話の画面（呼び出し・通話・放送・終わった知らせ）が出ると、ひとりでに戻る。終わってから数え直す。
 * 設定がまだ分からない間（`undefined`）は、暗くしない。
 * 効くのは、タブレットのアプリ（APK）の中だけ（ブラウザは明るさを変えられないので、何もしない）。
 */
export function useDimWhenIdle(
  settings: DimSettings | undefined,
  /** 暗くしない間（緊急地震速報が出ている時など）。暗くしていれば、すぐに戻す。 */
  keepAwake = false,
): {
  dark: boolean;
  wake: () => void;
} {
  const inCall = useCallView().screen !== "none";
  const afterSeconds = isTabletApp ? (settings?.afterSeconds ?? null) : null;
  const brightness = settings?.brightness ?? null;
  const [dark, setDark] = useState(false);
  const off = inCall || keepAwake || afterSeconds === null;

  // 読み込み直した直後は、前の画面が下げた明るさのままかもしれないので、戻してから始める
  useEffect(() => setDisplayBrightness(null), []);

  useEffect(() => {
    if (off) setDark(false);
  }, [off]);

  // 触るたびに数え直す。暗い間は数えない（`wake` で戻った時に、あらためて数え始める）
  useEffect(() => {
    if (off || dark) return;
    const rest = () => setDark(true);
    let timer = setTimeout(rest, afterSeconds * 1000);
    const touched = () => {
      clearTimeout(timer);
      timer = setTimeout(rest, afterSeconds * 1000);
    };
    for (const type of TOUCHES) window.addEventListener(type, touched, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const type of TOUCHES) window.removeEventListener(type, touched);
    };
  }, [off, dark, afterSeconds]);

  // 暗くしたまま画面を離れない（登録を消された時など）
  useEffect(() => {
    if (!dark || brightness === null) return;
    setDisplayBrightness(brightness);
    return () => setDisplayBrightness(null);
  }, [dark, brightness]);

  return { dark, wake: () => setDark(false) };
}
