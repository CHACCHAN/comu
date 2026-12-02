import type { ReactNode } from "react";
import { cx } from "./cx";
import { NavButton, type NavItem } from "./NavItem";

/** 上の帯の行き先の 1 つ（キオスクのレールと同じ形。`NavItem`）。 */
export type TopBarItem<T extends string> = NavItem<T>;

/**
 * 上の帯の行き先（クライアント。ふつうの Web のヘッダーの形）。左に `brand`（「comu」）、続けて行き先が、細い線で区切った升に並ぶ。
 * 選んである升は、骨組みの色で塗りつぶす。狭い画面（スマホ）では、升が、残りの幅を等しく分け合う。
 * 画面を送っても、上に付いたまま。キオスクの行き先は、レール（`Rail`。同じ行き先の部品 `NavButton` を、縦に並べる）。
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
    <header className="sticky top-0 z-20 border-line border-b bg-ground pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-bar w-full max-w-[76rem] items-stretch border-line min-[76rem]:border-x">
        {/* 文字サイズ「大」のスマホでは、行き先の名前を切らないように、`brand` を出さない */}
        <div className="flex shrink-0 items-center border-line border-r px-3 large-text:max-md:hidden md:px-6">
          {brand}
        </div>
        <nav aria-label={label} className="flex min-w-0 flex-1">
          <ul className="flex w-full items-stretch">
            {items.map((item, index) => (
              <li
                key={item.id}
                className={cx(
                  "flex min-w-0 flex-1 border-line md:flex-none",
                  item.end ? "md:border-l" : "border-r max-md:last:border-r-0",
                  index === firstEnd && "md:ml-auto",
                  item.end && "max-md:border-r max-md:last:border-r-0",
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
      </div>
    </header>
  );
}
