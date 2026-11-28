import type { ReactNode } from "react";
import { cx } from "./cx";
import { Wordmark } from "./Wordmark";

/**
 * 画面の枠（かんたんな方）。ホームの枠（`<AppShell>`）と同じ帯で、タブの無い画面（入口・登録・止まっている時）に使う:
 *   上の帯 … 「comu」と、右上の操作（`aside`。「やめる」など）
 *   中身   … `children`。`className` で並べ方を決める
 *   下の帯 … 文字サイズなどの道具（`bottom`）
 * 端の切り欠き（ノッチ）を避ける。
 */
export function Shell({
  aside,
  bottom,
  children,
  className,
}: {
  /** 右上に置くもの（「やめる」など）。 */
  aside?: ReactNode;
  /** 下の帯に置くもの（文字サイズなど）。 */
  bottom?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-line border-b-[0.09rem] bg-sky pt-[env(safe-area-inset-top)]">
        <div className="page-gutter mx-auto flex min-h-bar w-full max-w-[100rem] items-center justify-between gap-4">
          <Wordmark className="text-2xl sm:text-3xl" />
          {aside}
        </div>
      </header>
      <main
        className={cx("page-gutter mx-auto w-full max-w-[100rem] flex-1 py-4 sm:py-5", className)}
      >
        {children}
      </main>
      {bottom && <BottomBar>{bottom}</BottomBar>}
    </div>
  );
}

/** 下の帯。画面の下に付いたまま。 */
function BottomBar({ children }: { children: ReactNode }) {
  return (
    <footer className="sticky bottom-0 z-20 border-line border-t-[0.09rem] bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="page-gutter mx-auto flex min-h-bar w-full max-w-[100rem] items-center justify-between gap-x-3 py-2">
        {children}
      </div>
    </footer>
  );
}

/**
 * ホームの枠。店のタブレットのように、枠は動かず、中身だけが送られる:
 *   上の帯 … 「comu」と主なタブ（`tabs`）。画面の上に付いたまま
 *   中身   … 左に `children`、右に、出したままの面（`side`。広い画面だけ。狭い画面では、中身の側が畳んで出す）
 *   下の帯 … 文字サイズなどの道具（`bottom`）。画面の下に付いたまま
 * `fit` の時は、中身を、見えている広さ（上の帯と下の帯の間）にぴったり収める。中身は、高さを使い切る物（ホームの配置）にする。
 */
export function AppShell({
  tabs,
  aside,
  side,
  bottom,
  fit = false,
  children,
}: {
  tabs?: ReactNode;
  /** 上の帯の右に置くもの（この端末がどこの物か、など）。 */
  aside?: ReactNode;
  side?: ReactNode;
  bottom?: ReactNode;
  fit?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cx("flex flex-col", fit ? "h-dvh" : "min-h-dvh")}>
      <header className="sticky top-0 z-20 border-line border-b-[0.09rem] bg-sky pt-[env(safe-area-inset-top)]">
        <div className="page-gutter mx-auto flex min-h-bar w-full max-w-[100rem] items-center gap-4 sm:gap-6">
          <Wordmark className="text-2xl sm:text-3xl" />
          {/* 狭い画面でタブが収まらない時は、横に送る。台と三角の分だけ、下に余白を取る */}
          <div className="-my-1 min-w-0 flex-1 overflow-x-auto px-1 pt-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs}
          </div>
          {aside}
        </div>
      </header>

      <div
        className={cx(
          "page-gutter mx-auto grid w-full max-w-[100rem] flex-1 gap-x-6 py-4 sm:py-5",
          fit ? "min-h-0 grid-rows-[minmax(0,1fr)]" : "items-start",
          side !== undefined && side !== null && "lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]",
        )}
      >
        <main className={cx("min-w-0", fit && "flex min-h-0 flex-col")}>{children}</main>
        {side !== undefined && side !== null && (
          <aside className="sticky top-[calc(var(--spacing-bar)+env(safe-area-inset-top)+1.25rem)] hidden max-h-[calc(100dvh-2*var(--spacing-bar)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2.5rem)] min-h-0 lg:flex lg:flex-col">
            {side}
          </aside>
        )}
      </div>

      {bottom && <BottomBar>{bottom}</BottomBar>}
    </div>
  );
}
