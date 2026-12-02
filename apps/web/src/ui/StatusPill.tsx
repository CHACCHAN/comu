import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";
import { StatusLamp } from "./Status";

/**
 * いまの様子を 1 行で言う、押せる札（縦に置いたタブレットのホームの上・部屋の面の下の帯の「いまの様子」）。押すと、くわしく開く。
 * 形は、/ui の、押して進む行（`LineRow` の `onOpen`）と同じ: 細い線の白い四角に、右の端の「進む」の印。
 * 左に灯り、中に 1 言、右に、していることの札（`aside`）か「進む」の印。言葉は 1 行（入らない時は、2 行まで）。
 *   `lit`   … いま起きている（灯りが点いて、息をする。濃い字）
 *   そうでない時 … 何も起きていない（輪だけ。うすい字）
 */
export function StatusPill({
  lit,
  aside,
  className,
  children,
  ...rest
}: {
  lit: boolean;
  /** 右に置く物（`StatusChip`）。無ければ、「進む」の印。 */
  aside?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cx(
        "pressable flex min-h-touch-lg min-w-0 items-center gap-3 border border-line bg-surface py-2 pr-4 pl-5 text-left font-display text-lg leading-snug hover:bg-frame-wash md:text-xl",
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
