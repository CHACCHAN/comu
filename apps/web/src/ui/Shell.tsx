import type { ReactNode } from "react";
import { cx } from "./cx";
import { Wordmark } from "./Wordmark";

/**
 * 画面の枠（かんたんな方）。タブの無い画面（入口・登録・止まっている時）に使う:
 *   上の帯 … のれん（レールと同じ色）に「comu」と、右上の操作（`aside`。「やめる」など）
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
    <div className="flex min-h-dvh flex-col bg-ground">
      <header className="sticky top-0 z-20 animate-curtain origin-top rounded-b-lg bg-rail pt-[env(safe-area-inset-top)] text-on-rail">
        <div className="page-gutter mx-auto flex min-h-bar w-full max-w-[100rem] items-center justify-between gap-4">
          <Wordmark className="text-3xl text-on-rail md:text-4xl" />
          {aside}
        </div>
      </header>
      <main
        className={cx("page-gutter mx-auto w-full max-w-[100rem] flex-1 py-5 md:py-6", className)}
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
 * キオスク（壁のタブレット）の画面の枠（のれん＋まど）。左に行き先のレール（`rail`。のれん）、右に中身（まど）。
 * レールは動かず、中身だけが送られる。どの幅でも、この形（下のタブは持たない。壁のタブレットの大きさだけに合わせる）。
 * タブレットより狭い画面（スマホの幅で `/kiosk` を開いた時）では、形を縮めず、枠ごと横に送れるようにする。
 * `fit` の時は、中身を、見えている広さにぴったり収める（送らない。ホームの配置）。
 * `page` が変わると（行き先を選び直すと）、中身の面が、下からふわっと出る。
 */
export function AppShell({
  rail,
  fit = false,
  page,
  children,
}: {
  rail: ReactNode;
  fit?: boolean;
  /** いまの行き先を表す文字。変わると、中身が出直す。 */
  page: string;
  children: ReactNode;
}) {
  return (
    // 地震情報の帯が出ている間は、その高さの分だけ、全体を下げる（帯が中身に重ならない。alerts/AlertProvider.tsx）
    <div className="box-border h-dvh overflow-x-auto overflow-y-hidden bg-ground pt-[var(--alert-space,0px)]">
      {/*
        いちばん狭い形は、縦に置いたタブレット。それより狭い画面では、この幅のまま、横に送る。
        幅は、画面の幅で形を切り替える境目（`md`＝768px）と同じにするので、px で書く
        （rem で書くと、文字サイズ「大」の時に、縦に置いたタブレットの幅を越える）
      */}
      <div className="flex h-full min-w-[768px]">
        {rail}
        <main
          className={cx(
            "page-gutter min-h-0 min-w-0 flex-1 overscroll-contain pt-[max(1.5rem,env(safe-area-inset-top))] pb-6",
            fit ? "flex flex-col overflow-hidden" : "overflow-y-auto",
          )}
        >
          <div
            key={page}
            className={cx(
              "mx-auto flex w-full max-w-[80rem] animate-page flex-col gap-5",
              fit && "min-h-0 flex-1",
            )}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
