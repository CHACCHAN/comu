import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { SlidingPill } from "./motion";

export type BottomTab<T extends string> = {
  id: T;
  label: string;
  icon: ReactNode;
  /** 肩に出す、灯りの色の数（いま、つながっている人の数など）。0 は出さない。`badgeLabel` は、その読み方。 */
  badge?: number;
  badgeLabel?: string;
};

/**
 * 狭い画面（スマホ）の、下の行き先の列。広い画面の左のレールと同じ行き先を、絵と短い名前で並べる。
 * 選んである物は、印が滑って移る。`value` が null の時は、どれも選ばない。
 */
export function BottomTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: ReadonlyArray<BottomTab<T>>;
  value: T | null;
  onChange: (id: T) => void;
}) {
  const group = useId();
  return (
    <nav
      aria-label={label}
      className="shrink-0 bg-rail px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-around gap-1">
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <li key={tab.id} className="flex min-w-0 flex-1">
              <button
                type="button"
                aria-current={selected ? "page" : undefined}
                onClick={() => onChange(tab.id)}
                className={cx(
                  "pressable relative isolate flex min-h-touch-lg w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 font-display text-sm font-extrabold leading-tight",
                  selected ? "text-on-plate" : "text-on-rail",
                )}
              >
                {selected && (
                  <SlidingPill
                    group={group}
                    className="absolute inset-0 -z-1 rounded-md bg-plate"
                  />
                )}
                <span className={cx("flex [&>svg]:size-7", selected && "animate-hop")}>
                  {tab.icon}
                </span>
                <span className="max-w-full truncate">{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="absolute top-0.5 right-[calc(50%-1.9rem)] flex h-6 min-w-6 animate-pop items-center justify-center rounded-full bg-lamp px-1.5 text-sm leading-none text-on-lamp">
                    <span aria-hidden="true">{tab.badge}</span>
                    <span className="sr-only">（{tab.badgeLabel ?? tab.badge}）</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
