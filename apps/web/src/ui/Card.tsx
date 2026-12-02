import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/**
 * 白い面（暗い時はこげ茶）の class。地の上に載る、平らな面。下の縁は、うすい線だけ（厚い「台」は、押せる物の印なので、
 * 押せない面には付けない）。`<section>` などに直接付ける時に使う。
 * 影は `var(--shadow-card)` を直に使う（`shadow-card` と書くと、Tailwind が明るい時の値を書き込んでしまい、
 * 暗い時の値（index.css の `:root[data-theme="dark"]`）に替わらない）。
 */
export const CARD = "rounded-lg border border-line bg-surface shadow-[var(--shadow-card)]";

/**
 * はちみつ色が、ほのかに差した窓の地（絵を入れる所）。面の色に、はちみつ色を少し混ぜる。
 * 明るい時はクリーム、暗い時はあたたかいこげ茶になる（`sun-wash` は、暗い時に緑がかって見えるので使わない）。
 */
export const WARM_WELL = "bg-[color-mix(in_srgb,var(--color-sun)_18%,var(--color-surface))]";

/** 白い面（カード）。中の余白は、置く側が決める。 */
export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx(CARD, className)} {...rest}>
      {children}
    </div>
  );
}

/**
 * 見出しの帯が付いた面。帯は `band`（様子を見る面）か `frame`（選んだ物の面）。
 * 画面の横に置き続ける面や、ダイアログと同じ形。
 */
export function Panel({
  title,
  titleId,
  icon,
  tone = "band",
  footer,
  className,
  children,
}: {
  title: string;
  /** 見出しの id（`aria-labelledby` で指す時）。 */
  titleId?: string;
  icon?: ReactNode;
  tone?: "band" | "frame";
  /** 下に付ける、まとめの欄（合計など）。 */
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx(CARD, "flex flex-col overflow-hidden", className)}>
      <h2
        id={titleId}
        className={cx(
          "flex min-h-14 shrink-0 items-center gap-3 px-6 py-2 font-display text-lg font-extrabold leading-snug md:min-h-16 md:text-xl",
          tone === "band" ? "bg-band text-on-band" : "bg-frame text-on-frame",
        )}
      >
        {icon}
        {title}
      </h2>
      <div className="min-h-0 flex-1">{children}</div>
      {footer && (
        <div className="shrink-0 border-line border-t-[0.09rem] bg-well px-6 py-3">{footer}</div>
      )}
    </div>
  );
}
