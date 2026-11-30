import { LayoutGroup } from "motion/react";
import { createContext, type ReactNode, useContext, useId } from "react";
import { cx } from "./cx";
import { SlidingPill } from "./motion";

/**
 * 広い画面の左の、行き先の列（のれん）。上から、ホーム・部屋・人・管理。いちばん下に「その他」（`footer`）。
 * 選んである項目は、地の色になって右の中身とつながり（のれんをめくった形）、名前が表札になる。
 * 選び直すと、めくれた形が、押した項目へ滑って移る。項目が多い時（部屋が多い家）は、列だけを送る。
 */
export function Rail({
  label,
  footer,
  children,
}: {
  /** 列の名前（読み上げ用）。 */
  label: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const group = useId();
  return (
    <nav
      aria-label={label}
      className="flex h-full w-rail shrink-0 flex-col bg-rail pt-[env(safe-area-inset-top)] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)]"
    >
      <RailGroup.Provider value={group}>
        <LayoutGroup id={group}>
          {/* めくれた形の上下の切り欠きが、送る所の端で切れないように、上下を空ける */}
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {children}
          </ul>
        </LayoutGroup>
      </RailGroup.Provider>
      {footer && <div className="shrink-0 pr-5 pl-3">{footer}</div>}
    </nav>
  );
}

const RailGroup = createContext("rail");

/**
 * レールの 1 項目。名前（部屋は表札）と、その下に、いまの様子の 1 行（`status`）。
 * `off` は、つながらない部屋（点線の縁で、平らにする）。押すと、その行き先を開く。
 */
export function RailItem({
  name,
  icon,
  status,
  selected,
  off = false,
  size = "md",
  onSelect,
}: {
  name: string;
  icon?: ReactNode;
  status?: ReactNode;
  selected: boolean;
  off?: boolean;
  /** `sm` は、様子の行の無い項目（ホーム）。 */
  size?: "sm" | "md";
  onSelect: () => void;
}) {
  const group = useContext(RailGroup);
  return (
    <li className="relative">
      <button
        type="button"
        aria-current={selected ? "page" : undefined}
        data-selected={selected || undefined}
        onClick={onSelect}
        className={cx(
          "group pressable relative isolate ml-3 flex w-[calc(100%-2rem)] flex-col items-start justify-center gap-1 rounded-md px-4 py-2 text-left font-display",
          size === "md" ? "min-h-[5.75rem]" : "min-h-[4.5rem]",
          selected ? "text-ink" : off ? "text-rail-off" : "text-on-rail",
        )}
      >
        {/* 選んでいない時の面（浮いた札）。つながらない部屋は、点線の縁だけ */}
        <span
          aria-hidden="true"
          className={cx(
            "absolute inset-0 -z-2 rounded-[inherit] transition-opacity duration-200",
            off
              ? "border-[0.125rem] border-rail-off-line border-dashed"
              : "border-[0.09rem] border-rail-edge bg-rail-item shadow-[0_0.25rem_0_0_var(--color-rail-ledge)]",
            selected && "opacity-0",
          )}
        />
        {selected && (
          <SlidingPill
            group={`${group}-current`}
            className="absolute inset-y-0 left-0 -right-5 -z-1 rounded-l-md bg-ground"
          >
            {/* 上下の切り欠き: めくれた所が、右の中身へ、なめらかにつながる */}
            <span className="absolute -top-5 right-0 size-5 bg-ground">
              <span className="block size-full rounded-br-md bg-rail" />
            </span>
            <span className="absolute right-0 -bottom-5 size-5 bg-ground">
              <span className="block size-full rounded-tr-md bg-rail" />
            </span>
          </SlidingPill>
        )}
        <span
          className={cx(
            "flex max-w-full items-center gap-2 truncate text-2xl font-extrabold leading-tight",
            selected && "animate-pop rounded-sm bg-plate px-3 py-0.5 text-on-plate",
          )}
        >
          {icon && <span className="flex shrink-0 [&>svg]:size-7">{icon}</span>}
          <span className="truncate">{name}</span>
        </span>
        {status && (
          <span
            className={cx(
              "flex max-w-full items-center gap-2 truncate text-xl font-bold leading-8",
              selected ? "text-ink-soft" : off ? "text-rail-off" : "text-on-rail-soft",
            )}
          >
            {status}
          </span>
        )}
      </button>
    </li>
  );
}

/** レールの下の「その他」のような、行き先でない押す所。 */
export function RailButton({
  icon,
  children,
  onClick,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable relative isolate flex min-h-touch-lg w-full items-center gap-3 rounded-md border-[0.09rem] border-rail-edge bg-rail-item px-4 font-display text-xl font-extrabold text-on-rail shadow-[0_0.25rem_0_0_var(--color-rail-ledge)]"
    >
      {icon && <span className="flex shrink-0 [&>svg]:size-7">{icon}</span>}
      {children}
    </button>
  );
}

/**
 * 様子の行に置く、小さな札。`lamp` は通話中（灯りの色）、`plate` は「ここ」（この端末の部屋）。
 */
export function RailChip({
  tone,
  icon,
  children,
}: {
  tone: "lamp" | "plate";
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-8 items-center gap-1.5 rounded-sm px-3 font-extrabold leading-none",
        tone === "lamp"
          ? "bg-lamp text-on-lamp"
          : // レールの上では、レールの字の色の札。選んだ項目（地の色）の上では、表札の色
            "bg-on-rail text-rail group-data-selected:bg-plate group-data-selected:text-on-plate",
      )}
    >
      {icon && <span className="flex shrink-0 [&>svg]:size-5">{icon}</span>}
      {children}
    </span>
  );
}

/** 様子の行の、灯り（丸い印）。`lit` は点いている（つながる）、`off` は消えている（輪だけ）。 */
export function RailLamp({ state }: { state: "lit" | "off" }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "size-4 shrink-0 rounded-full",
        state === "lit" ? "bg-lamp ring-4 ring-lamp/25" : "border-[0.19rem] border-current",
      )}
    />
  );
}
