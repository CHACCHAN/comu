import { type CSSProperties, type KeyboardEvent, type ReactNode, useId, useRef } from "react";
import { cx } from "./cx";
import { SlidingPill } from "./motion";

export type TabDef<T extends string> = {
  id: T;
  label: string;
  icon?: ReactNode;
  /** タブの肩に出す、灯りの色の数（いま、つながっている人の数など）。0 は出さない。`badgeLabel` は、その読み方。 */
  badge?: number;
  badgeLabel?: string;
};

const tabId = (base: string, id: string) => `${base}-tab-${id}`;
const panelId = (base: string, id: string) => `${base}-panel-${id}`;

/**
 * 主なタブの列。選んであるタブは、青い札と、その下の小さな三角で示す。選び直すと、札が滑って移る。
 * 中身は `<TabPanels>` で出す（同じ `base` を渡す。`useId()` で作る）。
 * キーボードでは、左右の矢印で選ぶ。
 */
export function Tabs<T extends string>({
  base,
  label,
  tabs,
  value,
  onChange,
  className,
}: {
  base: string;
  /** タブの列の名前（読み上げ用）。 */
  label: string;
  tabs: ReadonlyArray<TabDef<T>>;
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  const group = useId();
  // 開いた直後は動かさない。選び直してからは、選んだタブの印が 1 度だけ跳ねる
  const first = useRef(value);
  const moved = useRef(false);
  if (first.current !== value) moved.current = true;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === value);
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.id);
    document.getElementById(tabId(base, next.id))?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx("flex items-start gap-1.5 sm:gap-3", className)}
    >
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={tabId(base, tab.id)}
            aria-selected={selected}
            aria-controls={panelId(base, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={onKeyDown}
            className={cx(
              "chunky tone-surface inline-flex min-h-touch shrink-0 items-center gap-2 rounded-md px-4 font-display text-base font-extrabold leading-tight sm:px-6 sm:text-lg",
              // スマホでは、印の下に名前を置いて、幅を詰める（4 つのタブが、送らずに並ぶ）
              "max-sm:min-w-14 max-sm:flex-col max-sm:justify-center max-sm:gap-0 max-sm:px-2 max-sm:py-1 max-sm:text-sm",
              "transition-[color,transform] duration-200",
              // 青い札は、選んだタブの中に描いてある。滑っている間、前のタブの字を覆わないように、選んでいないタブを手前にする
              selected ? "z-0 text-on-frame" : "z-1",
            )}
          >
            {selected && (
              <SlidingPill
                group={group}
                className="absolute inset-0 -z-1 rounded-md bg-frame shadow-ledge-frame"
              >
                {/* 選んであるタブの下の、小さな三角 */}
                <span className="absolute top-full left-1/2 mt-[0.28rem] -ml-[0.45rem] border-x-[0.45rem] border-x-transparent border-t-[0.42rem] border-t-frame-deep" />
              </SlidingPill>
            )}
            {tab.icon && (
              <span className={cx("flex shrink-0", selected && moved.current && "animate-hop")}>
                {tab.icon}
              </span>
            )}
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              // スマホでは、タブの肩に載せる（幅を取らない）
              <span className="flex h-6 min-w-6 animate-pop items-center justify-center rounded-full bg-lamp px-1.5 text-sm leading-none text-on-lamp max-sm:absolute max-sm:-top-1.5 max-sm:-right-1">
                <span aria-hidden="true">{tab.badge}</span>
                <span className="sr-only">（{tab.badgeLabel ?? tab.badge}）</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 選んであるタブの中身。タブを変えると、次の中身が、すぐに、進んだ向きから滑って出る（前の中身が消えるのは待たない）。
 * 開いた直後は、動かさずに出す。
 */
export function TabPanels<T extends string>({
  base,
  tabs,
  value,
  className,
  children,
}: {
  base: string;
  tabs: ReadonlyArray<TabDef<T>>;
  value: T;
  className?: string;
  children: (id: T) => ReactNode;
}) {
  const index = tabs.findIndex((tab) => tab.id === value);
  // 右のタブへ進んだら右から（1）、左へ戻ったら左から（-1）。開いた直後は 0（動かさない）
  const shown = useRef<{ index: number; from: -1 | 0 | 1 }>({ index, from: 0 });
  if (shown.current.index !== index) {
    shown.current = { index, from: index > shown.current.index ? 1 : -1 };
  }
  const from = shown.current.from;

  return (
    <div
      key={value}
      role="tabpanel"
      id={panelId(base, value)}
      aria-labelledby={tabId(base, value)}
      style={from === 0 ? undefined : ({ "--slide-from": from } as CSSProperties)}
      className={cx(from !== 0 && "animate-slide", className)}
    >
      {children(value)}
    </div>
  );
}
