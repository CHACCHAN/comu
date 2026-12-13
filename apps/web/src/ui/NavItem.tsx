import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * 行き先の 1 つ。クライアントの行き先（`TopBar`。スマホは下に浮かぶタブバー、広い画面は上に浮かぶ帯）と、
 * キオスクの左のサイドバー（`Rail`。縦に並べる）が、同じ物を使う。
 * 違うのは、並べ方と、出す物だけ（レールは、名前の下に、いまの様子の 1 行 `status` を出せる）。
 */
export type NavItem<T extends string> = {
  id: T;
  label: string;
  /** 名前に添える絵。レールでは名前の左、スマホのタブバーでは名前の上。広い画面の上の帯では、出さない。 */
  icon?: ReactNode;
  /** 灯りの色の数（いま、つながっている人の数など）。0 は出さない。`badgeLabel` は、その読み方。 */
  badge?: number;
  badgeLabel?: string;
  /** 名前の下の、いまの様子の 1 行（レールの部屋。灯りか札と、1 言）。クライアントの行き先では出さない。 */
  status?: ReactNode;
  /** いま使えない行き先（つながらない部屋）。形は同じで、薄い字。 */
  off?: boolean;
  /**
   * 行き先というより、道具の物（クライアントの「設定」・キオスクの「その他」）。上の帯では、右の端に、
   * レールでは、いちばん下に寄せる（スマホのタブバーでは、ほかと同じに並ぶ）。
   */
  end?: boolean;
};

/** 並べ方。`bar` はクライアントの行き先（横）、`rail` は左のサイドバー（縦。キオスク。壁のタブレットなので、大きい）。 */
export type NavLayout = "bar" | "rail";

/**
 * 選んである行き先の地（骨組みの色の、丸い面）。Liquid Glass のレンズ（`GlassLens`）が、この印（`data-glass-highlight`）を
 * 見つけて、選び直した時に、前の所から、ガラスのレンズになって移ってくる。レンズが動いている間は、ライブラリが、
 * 入れ物に `data-glass-moving` を付けるので、その間だけ隠す。WebGL2 が無い・動きを減らす端末では、この面が、その場で移る。
 */
function Highlight({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      data-glass-highlight=""
      className={cx("absolute inset-0 bg-frame [[data-glass-moving]_&]:opacity-0", className)}
    />
  );
}

/** 字の色。選んである時は、骨組みの上の字。レンズが動いていて、骨組みの色の面を隠している間（`data-glass-moving`）は、ふつうの字に戻す（ガラスの下で読める）。 */
function ink(selected: boolean, off: boolean | undefined): string {
  if (selected) return "text-on-frame [[data-glass-moving]_&]:text-ink";
  return off ? "text-ink-soft" : "text-ink";
}

/**
 * 行き先の 1 つを押す所。選んである時は、骨組みの色の丸い面（`Highlight`）。ほかは、指した・押した時だけ、うすく塗る。
 * レールでは、名前の左に絵、名前の下に、いまの様子の 1 行。スマホのタブバーでは、絵の下に名前、数の札は絵の右上。
 * 役割は、ふつうのボタン（選んである物は `aria-current="page"`）。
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
  const badge = item.badge !== undefined && item.badge > 0 && (
    <NavBadge layout={layout} count={item.badge} label={item.badgeLabel} />
  );
  if (layout === "rail") {
    return (
      <button
        type="button"
        aria-current={selected ? "page" : undefined}
        data-selected={selected || undefined}
        onClick={() => onSelect(item.id)}
        className={cx(
          // `group/nav`: 選んだ行（骨組みの色の面）の上の札と灯りが、面に溶けないように、色を返す（`ui/Status.tsx`）
          "group/nav relative flex w-full min-w-0 flex-col items-start justify-center gap-1 rounded-inset px-4 py-2 text-left font-display transition-colors duration-200 [[data-glass-moving]_&]:transition-none",
          // 押す所は、壁のタブレットの大きさ（様子の行のある行は、もう 1 段高い）
          item.status ? "min-h-touch-xl" : "min-h-touch-lg",
          ink(selected, item.off),
          !selected && "hover:bg-frame-wash active:bg-frame-wash",
        )}
      >
        {selected && <Highlight className="rounded-inset" />}
        <span className="relative z-20 flex max-w-full items-center gap-2 text-2xl font-extrabold leading-tight">
          {item.icon && <span className="flex shrink-0 [&>svg]:size-7">{item.icon}</span>}
          <span className="truncate">{item.label}</span>
          {badge}
        </span>
        {item.status && (
          // 札（「ここ」「通話中」）の行も、灯りの行も、同じ高さ（行の高さが、様子で揺れない）
          <span className="relative z-20 flex min-h-9 max-w-full items-center gap-2 truncate text-xl font-bold leading-tight">
            {item.status}
          </span>
        )}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-current={selected ? "page" : undefined}
      data-selected={selected || undefined}
      onClick={() => onSelect(item.id)}
      // 押す所は、帯の高さいっぱい。見える丸薬は、中の 1 段小さい面
      className={cx(
        "group/nav flex h-full w-full min-w-0 items-center justify-center font-display",
        ink(selected, item.off),
      )}
    >
      <span
        className={cx(
          "relative flex h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-sm font-bold leading-none transition-colors duration-200 [[data-glass-moving]_&]:transition-none",
          "md:h-11 md:w-auto md:flex-row md:gap-1.5 md:px-5 md:text-base",
          !selected && "group-hover/nav:bg-frame-wash group-active/nav:bg-frame-wash",
        )}
      >
        {selected && <Highlight className="rounded-full" />}
        {item.icon && (
          <span className="relative z-20 flex shrink-0 md:hidden [&>svg]:size-6">{item.icon}</span>
        )}
        <span className="relative z-20 max-w-full truncate">{item.label}</span>
        {badge}
      </span>
    </button>
  );
}

/** 灯りの色の数の札（いま、つながっている人の数）。読み上げでは `label`（「いま 2 人」）。スマホのタブバーでは、絵の右上。 */
function NavBadge({ layout, count, label }: { layout: NavLayout; count: number; label?: string }) {
  return (
    <span
      className={cx(
        "relative z-20 flex shrink-0 items-center justify-center rounded-full bg-lamp leading-none text-on-lamp",
        layout === "rail"
          ? "h-8 min-w-8 px-2 text-xl"
          : "h-5 min-w-5 px-1.5 text-sm max-md:absolute max-md:top-1 max-md:left-1/2 max-md:ml-1.5",
      )}
    >
      <span aria-hidden="true">{count}</span>
      {/* 読み上げだけの言葉。字の大きさを 0 にする: ガラスのレンズ（`GlassLens`）は、入れ物の中の字を、自分の絵に
          描き写すので、隠しただけの字（`sr-only`）は、選んである項目の上に、そのまま出てしまう（幅の無い字は、写さない） */}
      <span className="sr-only text-[0px]">（{label ?? count}）</span>
    </span>
  );
}
