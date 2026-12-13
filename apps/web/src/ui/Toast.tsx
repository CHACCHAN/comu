import { type ReactNode, useCallback } from "react";
import {
  GlassToast,
  GlassToaster,
  GlassToastTitle,
  toast as push,
} from "../liquid-glass/glass-toast";
import { CheckIcon } from "./icons";

/** 知らせを出しておく長さ（描かれてから数える）。 */
const SHOW_MS = 4_000;

/** 重なった知らせを開いた時の、頭のボタンの言葉。 */
const LABELS = { less: "たたむ", clear: "全部消す" };

/**
 * 終わったことを、画面の上に少しの間だけ知らせる（「保存しました」など）。Liquid Glass UI の Toast
 * （`src/liquid-glass/glass-toast.tsx` の `GlassToaster`）: 上のまん中に、ガラスの板が、ふくらんで出て、
 * 4 秒で消える。出る時に、ページを板の方へ寄せる動き（ライブラリの `gather`）は、切ってある: ページの全部を絵に
 * 写すので重く、動きは控えめにする決まりにも合わない（作った側が決めた。2026-12-14）。続けて出た知らせは、
 * いちばん新しい物の後ろに重なり、押すと、一覧に開く（「たたむ」「全部消す」）。1 つずつ、横へ払っても消せる（Esc でも）。
 * 板には、はちみつ色の丸の、できた印と、言葉。キオスクでも、クライアントでも、同じ形（字の大きさだけが、側で違う）。
 * 開いているダイアログ・通話の画面よりも、前に出る（いちばん上の層。働き＝並び・読み上げ・払う・Esc は、UI SDK）。
 * ライブラリの、角の小さな ×（22px。読み上げの名前は "Close" で、言葉を渡す口が無い）は、出さない: 押す所は 48px
 * 以上、の決まりに合わず、4 秒で消える物に、消すボタンは要らない。
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <GlassToaster
        gather={false}
        side="top"
        align="center"
        aria-label="知らせ"
        labels={LABELS}
        tint={0.8}
        // 広い画面のクライアントでは、上に浮かぶ行き先の帯（`TopBar`）に重ならないよう、帯の下に出す
        className="w-[min(34rem,calc(100vw-2rem))] text-ink client:md:top-[calc(var(--alert-space,0px)+max(0.75rem,env(safe-area-inset-top,0px))+var(--spacing-bar)+0.75rem)]!"
      >
        {() => (
          <GlassToast
            // 角の ×（ライブラリの物。22px で、名前は "Close"）は、出さない
            className="rounded-card text-base! md:text-lg! kiosk:text-xl! [&>button[aria-label=Close]]:hidden"
            // はちみつ色の丸に、できた印
            icon={
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sun text-on-sun kiosk:size-12">
                <CheckIcon className="size-6 kiosk:size-7" />
              </span>
            }
          >
            <GlassToastTitle className="min-w-0 flex-1 py-0.5 pr-3 font-bold font-display leading-snug" />
          </GlassToast>
        )}
      </GlassToaster>
    </>
  );
}

/**
 * 知らせを出す働き（`show("保存しました")`）。どこから呼んでも、同じ 1 つの並びに出る。
 *
 * 4 秒は、出した時からではなく、描かれてから数える: ライブラリの持ち時間は、出した時から進むので、画面を描くのが
 * 遅い時（ダイアログが閉じる・ガラスを作る、が重なる所）には、1 度も見えないまま、消える事があった（ソフトウェアで
 * 描く環境で、1 枚に数秒かかり、そうなった。2026-12-14）。それで、持ち時間は渡さず（消えない知らせにして）、
 * 絵が 2 枚進んでから、こちらで数えて消す。見えていないタブでは、絵が進まないので、戻ってきてから数える。
 */
export function useToast(): (message: string) => void {
  return useCallback((message: string) => {
    const id = push.success(message, { duration: Number.POSITIVE_INFINITY });
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        window.setTimeout(() => push.dismiss(id), SHOW_MS);
      }),
    );
  }, []);
}
