import type { ReactNode } from "react";
import { useBackdropNudge } from "./backdrop-nudge";
import { cx } from "./cx";

/**
 * キオスク（壁のタブレット）の画面の枠（のれん＋まど）。左に行き先のレール（`rail`。のれん）、右に中身（まど）。
 * レールは動かず、中身だけが送られる。どの幅でも、この形（下のタブは持たない。壁のタブレットの大きさだけに合わせる）。
 * タブレットより狭い画面（スマホの幅で `/kiosk` を開いた時）では、形を縮めず、枠ごと横に送れるようにする。
 * iPadOS の形: レールは、左に浮かぶサイドバー（丸い面。`Rail`）で、中身との間に線は引かない。
 * 地（`html` のグラデーション。`src/glass.css`）は、塗りつぶさない（透明なガラスが、後ろに映す）。
 * `fit` の時は、中身を、見えている広さにぴったり収める（送らない。ホームの配置）。
 * `page` が変わると（行き先を選び直すと）、中身が、すっと出直す（動きは控えめ。`WebShell` と同じ）。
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
  // 中身が、送らずに替わった時に、透明なガラス（ボタン・レールのレンズ）へ、後ろを撮り直すように知らせる
  const frame = useBackdropNudge<HTMLDivElement>();
  return (
    // 地震情報の帯が出ている間は、その高さの分だけ、全体を下げる（帯が中身に重ならない。alerts/AlertProvider.tsx）
    <div
      ref={frame}
      className="box-border h-dvh overflow-x-auto overflow-y-hidden pt-[var(--alert-space,0px)]"
    >
      {/*
        いちばん狭い形は、縦に置いたタブレット。それより狭い画面では、この幅のまま、横に送る。
        幅は、画面の幅で形を切り替える境目（`md`＝768px）と同じにするので、px で書く
        （rem で書くと、文字サイズ「大」の時に、縦に置いたタブレットの幅を越える）
      */}
      <div className="flex h-full min-w-[768px]">
        {rail}
        <main
          className={cx(
            // 上下と左右の余白は、レールの外の余白と同じ（面の端が、レールの面の端とそろう）
            "min-h-0 min-w-0 flex-1 overscroll-contain pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-3",
            fit ? "flex flex-col overflow-hidden" : "overflow-y-auto",
          )}
        >
          <div
            key={page}
            className={cx(
              "mx-auto flex w-full max-w-[80rem] animate-fade flex-col gap-3",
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
