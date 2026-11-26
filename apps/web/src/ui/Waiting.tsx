import { cx } from "./cx";

/**
 * 待っている印。3 つの点が、順に跳ねる（くり返す動き。1 画面に 1 つまで）。
 * 色は灯りの色。大きさは `className`（1 つの点の大きさ。既定は `size-2.5`）で決める。飾りなので読み上げない。
 */
export function WaitingDots({ className = "size-2.5" }: { className?: string }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center gap-[0.4em]">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{ animationDelay: `${i * 0.16}s` }}
          className={cx("animate-wait rounded-full bg-lamp", className)}
        />
      ))}
    </span>
  );
}
