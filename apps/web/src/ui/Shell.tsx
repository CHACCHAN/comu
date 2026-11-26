import type { ReactNode } from "react";
import { cx } from "./cx";
import { Wordmark } from "./Wordmark";

/** 画面の枠。上に「comu」と右上の操作、下に中身。端の切り欠き（ノッチ）を避ける。 */
export function Shell({
  aside,
  children,
  className,
}: {
  /** 右上に置くもの（名前・ログアウトなど）。 */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="page-gutter mx-auto flex min-h-dvh w-full max-w-7xl flex-col">
      <header className="flex min-h-20 items-center justify-between gap-4">
        <Wordmark className="text-2xl" />
        {aside}
      </header>
      <main className={cx("flex-1 pb-16", className)}>{children}</main>
    </div>
  );
}
