import type { ReactNode } from "react";
import { NavButton, type NavItem } from "./NavItem";

/**
 * キオスクの左の、行き先の列（のれん）。クライアントの上の帯（`TopBar`）を、縦にした形で、行き先の 1 つは、同じ部品
 * （`NavButton`。選んである行は、骨組みの色で塗りつぶす・灯りの色の数の札）。違うのは、並べ方と、出す物だけ:
 *   上の端に `brand`（「comu」）、続けて行き先が、細い線で区切った行で縦に並び（部屋の行は、名前の下に、いまの様子の 1 行）、
 *   道具の物（`end`。「その他」）は、いちばん下（上に細い線）。
 * 地は画面と同じで、中身との境は、細い線 1 本。行き先が多い時（部屋が多い家）は、列だけを送る。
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
      className="flex h-full w-rail shrink-0 flex-col border-line border-r bg-ground pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
    >
      {brand && (
        <div className="flex h-bar shrink-0 items-center border-line border-b px-5">{brand}</div>
      )}
      <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>li]:border-line [&>li]:border-b">
        {places.map(row)}
      </ul>
      {tools.length > 0 && (
        <ul className="flex shrink-0 flex-col border-line border-t [&>li+li]:border-line [&>li+li]:border-t">
          {tools.map(row)}
        </ul>
      )}
    </nav>
  );
}
