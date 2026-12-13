import type { ReactNode } from "react";
import { GlassLens } from "../liquid-glass";
import { PANEL } from "./Card";
import { NavButton, type NavItem } from "./NavItem";

/**
 * キオスクの左の、行き先の列（のれん）。iPadOS のサイドバーの形: 地の上に、余白をあけて浮かぶ、丸い面（`PANEL`。ガラスにはしない。
 * 字を読む所なので、不透明）。行き先の 1 つは、クライアントの行き先（`TopBar`）と同じ部品（`NavButton`）。
 *   上の端に `brand`（「comu」）、続けて行き先が縦に並び（部屋の行は、名前の下に、いまの様子の 1 行）、
 *   道具の物（`end`。「その他」）は、いちばん下。行と行の間に、線は引かない（選んだ行は、骨組みの色の丸い面）。
 * 選び直すと、Liquid Glass のレンズ（`GlassLens`）が、前の行から、新しい行へ移る。
 * 行き先が多い時（部屋が多い家）は、列の中だけを送る。
 */
export function Rail<T extends string>({
  label,
  brand,
  items,
  value,
  onChange,
}: {
  /** 列の名前（読み上げ用）。 */
  label: string;
  /** 上の端に置く物（「comu」）。 */
  brand?: ReactNode;
  items: ReadonlyArray<NavItem<T>>;
  value: T | null;
  onChange: (id: T) => void;
}) {
  const places = items.filter((item) => !item.end);
  const tools = items.filter((item) => item.end);
  const row = (item: NavItem<T>) => (
    <li key={item.id} className="flex">
      <NavButton layout="rail" item={item} selected={item.id === value} onSelect={onChange} />
    </li>
  );
  return (
    <nav
      aria-label={label}
      className="flex h-full w-rail shrink-0 flex-col pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]"
    >
      {/*
        レンズの入れ物（`GlassLens` は、入れ物の初めの子）。レンズは、指で引いて動かす向きに合わせて、入れ物の `touch-action` を
        変える（縦のレンズでは、縦に送れなくなる）。行き先はボタンで、引いては選ばないので、送れるままにする（`touch-auto!`）
      */}
      <div className={`relative isolate flex min-h-0 flex-1 flex-col touch-auto! ${PANEL}`}>
        <GlassLens value={value} orientation="vertical" />
        {brand && <div className="flex h-16 shrink-0 items-center px-6">{brand}</div>}
        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {places.map(row)}
        </ul>
        {tools.length > 0 && <ul className="flex shrink-0 flex-col gap-1 p-2">{tools.map(row)}</ul>}
      </div>
    </nav>
  );
}
