import type { ReactNode } from "react";
import { cx } from "./cx";

export type TopBarItem<T extends string> = {
  id: T;
  label: string;
  /** 名前の横に出す、灯りの色の数（いま、つながっている人の数など）。0 は出さない。`badgeLabel` は、その読み方。 */
  badge?: number;
  badgeLabel?: string;
  /** 広い画面で、右の端に寄せる（設定など、行き先というより道具の物）。 */
  end?: boolean;
};

/**
 * 上の帯の行き先（クライアント。ふつうの Web のヘッダーの形）。左に `brand`（「comu」）、続けて行き先が、細い線で区切った升に並ぶ。
 * 選んである升は、骨組みの色で塗りつぶす。狭い画面（スマホ）では、升が、残りの幅を等しく分け合う。
 * 画面を送っても、上に付いたまま。キオスクの行き先は、レール（`Rail`）と下のタブ（`BottomTabs`）。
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
            {items.map((item, index) => {
              const selected = item.id === value;
              return (
                <li
                  key={item.id}
                  className={cx(
                    "flex min-w-0 flex-1 border-line md:flex-none",
                    item.end ? "md:border-l" : "border-r max-md:last:border-r-0",
                    index === firstEnd && "md:ml-auto",
                    item.end && "max-md:border-r max-md:last:border-r-0",
                  )}
                >
                  <button
                    type="button"
                    aria-current={selected ? "page" : undefined}
                    onClick={() => onChange(item.id)}
                    className={cx(
                      "flex w-full min-w-0 items-center justify-center gap-1.5 px-1 font-display text-base font-bold leading-none transition-colors duration-150 md:px-6",
                      selected
                        ? "bg-frame text-on-frame"
                        : "text-ink hover:bg-frame-wash active:bg-frame-wash",
                    )}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center bg-lamp px-1 text-sm leading-none text-on-lamp">
                        <span aria-hidden="true">{item.badge}</span>
                        <span className="sr-only">（{item.badgeLabel ?? item.badge}）</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
