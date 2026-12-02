import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * 行き先の 1 つ。クライアントの上の帯（`TopBar`。横に並べる）と、キオスクの左のレール（`Rail`。縦に並べる）が、同じ物を使う。
 * 違うのは、並べ方と、出す物だけ（レールは、名前の下に、いまの様子の 1 行 `status` を出せる）。
 */
export type NavItem<T extends string> = {
  id: T;
  label: string;
  /** 名前の左の絵（レールのホーム・人・その他）。 */
  icon?: ReactNode;
  /** 名前の横に出す、灯りの色の数（いま、つながっている人の数など）。0 は出さない。`badgeLabel` は、その読み方。 */
  badge?: number;
  badgeLabel?: string;
  /** 名前の下の、いまの様子の 1 行（レールの部屋。灯りか札と、1 言）。上の帯では出さない。 */
  status?: ReactNode;
  /** いま使えない行き先（つながらない部屋）。形は同じで、薄い字。 */
  off?: boolean;
  /**
   * 行き先というより、道具の物（クライアントの「設定」・キオスクの「その他」）。上の帯では、広い画面で右の端に、
   * レールでは、いちばん下に寄せる。
   */
  end?: boolean;
};

/** 並べ方。`bar` は上の帯（横。クライアント）、`rail` は左のレール（縦。キオスク。壁のタブレットなので、大きい）。 */
export type NavLayout = "bar" | "rail";

/**
 * 行き先の 1 つを押す所。選んである時は、骨組みの色で塗りつぶす。ほかは、指した・押した時だけ、うすく塗る。
 * 名前の横に、灯りの色の数の札（`badge`）。レールでは、名前の左に絵、名前の下に、いまの様子の 1 行。
 */
export function NavButton<T extends string>({
  layout,
  item,
  selected,
  onSelect,
}: {
  layout: NavLayout;
  item: NavItem<T>;
  selected: boolean;
  onSelect: (id: T) => void;
}) {
  const rail = layout === "rail";
  const name = (
    <>
      {item.icon && <span className="flex shrink-0 [&>svg]:size-7">{item.icon}</span>}
      <span className="truncate">{item.label}</span>
      {item.badge !== undefined && item.badge > 0 && (
        <NavBadge layout={layout} count={item.badge} label={item.badgeLabel} />
      )}
    </>
  );
  return (
    <button
      type="button"
      aria-current={selected ? "page" : undefined}
      data-selected={selected || undefined}
      onClick={() => onSelect(item.id)}
      className={cx(
        // `group/nav`: 選んだ行（骨組みの色の塗り）の上の札と灯りが、塗りに溶けないように、色を返す（`ui/Status.tsx`）
        "group/nav flex w-full min-w-0 font-display transition-colors duration-150",
        rail
          ? cx(
              "flex-col items-start justify-center gap-1 px-5 py-2 text-left",
              // 押す所は、壁のタブレットの大きさ（様子の行のある行は、もう 1 段高い）
              item.status ? "min-h-touch-xl" : "min-h-touch-lg",
            )
          : "items-center justify-center gap-1.5 px-1 text-base font-bold leading-none md:px-6",
        selected
          ? "bg-frame text-on-frame"
          : cx("hover:bg-frame-wash active:bg-frame-wash", item.off ? "text-ink-soft" : "text-ink"),
      )}
    >
      {rail ? (
        <>
          <span className="flex max-w-full items-center gap-2 text-2xl font-extrabold leading-tight">
            {name}
          </span>
          {item.status && (
            // 札（「ここ」「通話中」）の行も、灯りの行も、同じ高さ（行の高さが、様子で揺れない）
            <span className="flex min-h-9 max-w-full items-center gap-2 truncate text-xl font-bold leading-tight">
              {item.status}
            </span>
          )}
        </>
      ) : (
        name
      )}
    </button>
  );
}

/** 名前の横の、灯りの色の数の札（いま、つながっている人の数）。読み上げでは `label`（「いま 2 人」）。 */
function NavBadge({ layout, count, label }: { layout: NavLayout; count: number; label?: string }) {
  return (
    <span
      className={cx(
        "flex shrink-0 items-center justify-center bg-lamp leading-none text-on-lamp",
        layout === "rail" ? "h-8 min-w-8 px-1.5 text-xl" : "h-5 min-w-5 px-1 text-sm",
      )}
    >
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">（{label ?? count}）</span>
    </span>
  );
}
