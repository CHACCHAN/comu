import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/** 白い面の class。地（空の色）の上に載り、下に台の厚みが見える。`<section>` などに直接付ける時に使う。 */
export const CARD = "rounded-lg border-[0.09rem] border-line bg-surface shadow-ledge";

/** 白い面（カード）。中の余白は、置く側が決める。 */
export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx(CARD, className)} {...rest}>
      {children}
    </div>
  );
}

/**
 * 見出しの帯が付いた面。帯は紺（様子を見る面）か青（選んだ物の面）。
 * 画面の横に置き続ける面（「いまの様子」）や、ダイアログと同じ形。
 */
export function Panel({
  title,
  titleId,
  icon,
  tone = "navy",
  footer,
  className,
  children,
}: {
  title: string;
  /** 見出しの id（`aria-labelledby` で指す時）。 */
  titleId?: string;
  icon?: ReactNode;
  tone?: "navy" | "blue";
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
          "flex min-h-13 shrink-0 items-center gap-2.5 px-5 font-display text-lg font-extrabold",
          tone === "navy" ? "bg-navy text-on-navy" : "bg-blue text-on-blue",
        )}
      >
        {icon}
        {title}
      </h2>
      <div className="min-h-0 flex-1">{children}</div>
      {footer && (
        <div className="shrink-0 border-line border-t-[0.09rem] bg-well px-5 py-3">{footer}</div>
      )}
    </div>
  );
}
