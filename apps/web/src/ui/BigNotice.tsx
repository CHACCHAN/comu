import type { ReactNode } from "react";
import { CARD, WARM_WELL } from "./Card";
import { cx } from "./cx";

/**
 * 画面のまん中に 1 つだけ出す、大きな知らせ（いまは使えません・番号の期限が切れました・登録できました）。
 * 上から、絵の窓・見出し（その画面の `h1`）・短い 1 行・次にすること 1 つ（`action`。`Button` の `size="big"`）・小さな添え物。
 * スマホでは、絵を小さくして、押す所が最初の 1 画面に入るようにする（絵の大きさは、置く側が `h-16 md:h-28` のように決める）。
 * `tone="warm"` は、うまくいった時（窓が、あたたかい色。面は敷かず、地の上にそのまま出す）。
 */
export function BigNotice({
  picture,
  title,
  tone = "plain",
  action,
  footer,
  children,
}: {
  picture: ReactNode;
  title: string;
  tone?: "plain" | "warm";
  action?: ReactNode;
  /** 押す所の下に添える、小さな物（残りの時間の線・短い 1 言）。 */
  footer?: ReactNode;
  /** 短い 1 行（訳・次にすること）。 */
  children?: ReactNode;
}) {
  return (
    <div
      className={cx(
        "mx-auto flex w-full max-w-2xl flex-col items-center gap-4 text-center md:gap-6",
        tone === "plain" ? cx(CARD, "animate-pop px-5 py-6 sm:px-10 md:py-10") : "py-2 md:py-4",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "relative flex shrink-0 items-center justify-center rounded-lg px-7 py-4 md:px-12 md:py-8",
          tone === "plain" ? "bg-well" : cx(WARM_WELL, "animate-pop"),
        )}
      >
        {picture}
      </span>
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-balance font-display text-2xl font-extrabold leading-snug md:text-4xl">
          {title}
        </h1>
        {children && (
          <p className="max-w-[28em] text-balance text-base text-ink-soft md:text-xl">{children}</p>
        )}
      </div>
      {action}
      {footer}
    </div>
  );
}
