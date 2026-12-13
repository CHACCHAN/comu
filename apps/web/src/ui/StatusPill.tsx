import type { ButtonHTMLAttributes, ReactNode } from "react";
import { PANEL } from "./Card";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";
import { StatusLamp } from "./Status";

/**
 * いまの様子を 1 行で言う、押せる札（縦に置いたタブレットのホームの上・部屋の面の下の帯の「いまの様子」）。押すと、くわしく開く。
 * 形は、押して進む行（`LineRow` の `onOpen`）を 1 つだけ置いた、丸い面（iOS の「設定」の、1 行だけのまとまり）。右の端に「進む」の印。押すと、少し縮む。
 * 左に灯り、中に 1 言、右に、していることの札（`aside`）か「進む」の印。言葉は 1 行（入らない時は、2 行まで）。
 *   `lit`   … いま起きている（灯りが点いて、息をする。濃い字）
 *   そうでない時 … 何も起きていない（輪だけ。うすい字）
 *   `inset` … 面の中（部屋の面の下の帯 `PageFoot`）に置く時。自分の面と縁を持たず、うすく塗った丸い札になる（面の中に、面を重ねない）
 */
export function StatusPill({
  lit,
  aside,
  inset = false,
  className,
  children,
  ...rest
}: {
  lit: boolean;
  /** 右に置く物（`StatusChip`）。無ければ、「進む」の印。 */
  aside?: ReactNode;
  /** 面の中に置く（縁を二重にしない）。 */
  inset?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cx(
        inset ? "rounded-card bg-frame-wash" : cx(PANEL, "hover:bg-frame-wash"),
        "flex min-h-touch-lg min-w-0 items-center gap-3 py-2 pr-4 pl-5 text-left font-display text-lg leading-snug transition-[transform,background-color] duration-150 active:scale-[0.985] motion-reduce:transition-none md:text-xl",
        lit ? "font-extrabold" : "font-bold text-ink-soft",
        className,
      )}
      {...rest}
    >
      <StatusLamp state={lit ? "lit" : "off"} breathe={lit} />
      <span className="line-clamp-2 min-w-0">{children}</span>
      <span className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap">
        {aside ?? <ChevronRightIcon className="size-6 text-ink-soft" />}
      </span>
    </button>
  );
}
