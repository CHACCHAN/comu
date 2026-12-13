import type { ReactNode } from "react";
import { GlassCard, GlassLens } from "../liquid-glass";
import { cx } from "./cx";
import { NavButton, type NavItem } from "./NavItem";

/** クライアントの行き先の 1 つ（キオスクのレールと同じ形。`NavItem`）。 */
export type TopBarItem<T extends string> = NavItem<T>;

/**
 * クライアントの行き先（iOS 26 の形）。ガラスの丸薬（Liquid Glass の `GlassCard`。面の色のガラス）の中に並べる:
 *   スマホ（`md` より狭い）… 画面の下に浮かぶタブバー。項目は、絵の下に名前で、幅を等しく分け合う。数の札は、絵の右上。`brand` は出さない。
 *   広い画面（`md` から）… 画面の上に浮かぶ帯。左に `brand`（「comu」）、続けて行き先、道具の物（`end`。「設定」）は右の端。絵は出さない。
 * 選んである項目は、骨組みの色の丸薬。選び直すと、ガラスのレンズ（`GlassLens`）が、前の項目から移る。
 * 役割は、どちらも `nav` とボタン（選んである物は `aria-current="page"`）。要素は 1 組で、幅で、置く所と並べ方だけを変える。
 * 画面の枠（`WebShell`）は、縦に積む flex なので、スマホでは、いちばん下へ回して（`order-last`）、下に貼り付ける
 * （場所を取ったまま浮かぶので、中身の終わりが、バーの下に隠れない）。
 * 丸薬は、後ろを映さない、色の付いたガラス（`material="tinted"`。色は、面の色。縁の光と影は、ガラスのまま）。
 * 後ろを、ぼかして映すガラス（`clear`）にすると、行き先を替えた後も、前のページの字が、帯の中に、ぼやけて残った
 * （ライブラリの、後ろの絵が、ページを送らずに中身が替わった時に、新しくならない。大きなガラスだけ。撮り直しの合図を
 * 送っても直らず、帯の大きさが変わった時にだけ、直った。2026-12-14 に、ソフトウェアの描画で確かめた）。
 * 映さなければ、送っている間に、ページを描き直す手間も無い。
 */
export function TopBar<T extends string>({
  label,
  brand,
  items,
  value,
  onChange,
}: {
  label: string;
  brand: ReactNode;
  items: ReadonlyArray<TopBarItem<T>>;
  value: T | null;
  onChange: (id: T) => void;
}) {
  const firstEnd = items.findIndex((item) => item.end);
  return (
    <header
      className={cx(
        // 帯のまわりは、押しても下の中身に届く（帯そのものだけが、押す所）
        "pointer-events-none sticky z-20 px-3 md:px-6",
        // 帯のガラスの絵（canvas）は、影の分だけ、帯の外まで広い。下に付いた帯では、それが、ページの終わりより下へ出て、
        // ページが、その分だけ余計に送れてしまう（いちばん下で、帯が浮き上がる）。はみ出しを、送れる広さに数えさせない
        "contain-layout",
        "max-md:bottom-0 max-md:order-last max-md:pt-2 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        "md:top-[var(--alert-space,0px)] md:pt-[max(0.75rem,env(safe-area-inset-top))] md:pb-1",
      )}
    >
      <GlassCard
        material="tinted"
        // ガラスを描けない端末・描かれる前は、面と同じ、うすい線（描けたら、縁は、ガラスが描く）
        className="bg-surface not-data-glass-ready:ring-1 not-data-glass-ready:ring-line/50 dark:not-data-glass-ready:ring-line/70 pointer-events-auto mx-auto flex h-18 w-full max-w-md items-stretch rounded-full px-2 text-ink! md:h-bar md:max-w-[76rem] md:px-1.5"
      >
        <div className="relative z-20 flex shrink-0 items-center px-5 max-md:hidden">{brand}</div>
        {/* レンズの入れ物（`GlassLens` は、入れ物の初めの子） */}
        <nav aria-label={label} className="relative isolate flex min-w-0 flex-1">
          <GlassLens value={value} orientation="horizontal" />
          <ul className="flex w-full items-stretch gap-1">
            {items.map((item, index) => (
              <li
                key={item.id}
                className={cx(
                  "flex min-w-0 flex-1 md:flex-none",
                  index === firstEnd && "md:ml-auto",
                )}
              >
                <NavButton
                  layout="bar"
                  item={item}
                  selected={item.id === value}
                  onSelect={onChange}
                />
              </li>
            ))}
          </ul>
        </nav>
      </GlassCard>
    </header>
  );
}
