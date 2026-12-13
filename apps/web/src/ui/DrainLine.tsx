import type { CSSProperties } from "react";
import { cx } from "./cx";

/**
 * 減っていく、細い線（残りの時間）。左から右へ伸びた線が、左へ縮んでいく。どの画面でも、この形
 * （登録の番号の残り・呼び出しの残り・ひとりでに進むまで・終わった知らせが消えるまで）。
 *   `left`  残りの割合（0〜1）。変わると、なめらかに縮む
 *   `ms`    この長さをかけて、ひとりでに縮む（`delayMs` が負なら、途中から始まる）。1 度決めたら、描き直してもやり直さない
 * 飾りなので読み上げない（残りは、言葉で添える）。長さと置き方は、置く側が `className`（幅・`flex-1`・`absolute`）で決める。
 */
export function DrainLine({
  left,
  ms,
  delayMs = 0,
  className,
}: {
  left?: number;
  ms?: number;
  delayMs?: number;
  className?: string;
}) {
  const style: CSSProperties =
    ms === undefined
      ? { transform: `scaleX(${Math.min(1, Math.max(0, left ?? 1))})` }
      : { animationDuration: `${ms}ms`, animationDelay: `${delayMs}ms` };
  return (
    <span
      aria-hidden="true"
      className={cx("block h-1 overflow-hidden rounded-full bg-line", className)}
    >
      <span
        style={style}
        className={cx(
          "block h-full origin-left bg-ink-soft",
          ms === undefined
            ? "transition-transform duration-1000 ease-linear"
            : "animate-countdown motion-reduce:hidden",
        )}
      />
    </span>
  );
}
