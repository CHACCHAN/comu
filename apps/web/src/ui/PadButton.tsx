import type { ButtonHTMLAttributes } from "react";
import { GlassButton } from "../liquid-glass";
import "./glass-rules";
import { cx } from "./cx";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "aria-label"> & {
  /** 読み上げの名前。 */
  label: string;
  /** ガラスの色（地と字の class。`bg-lamp-wash` など、決まりのうすい色）。 */
  tint: string;
  /** 返事を待っている間（ほかの升が薄くなっても、この升は薄くしない）。 */
  busy?: boolean;
  onClick?: (event: React.MouseEvent<HTMLElement>) => unknown;
};

/**
 * 升の形の、大きな押す物（効果音の升）。絵と名前を、縦に積む。角の丸い四角の、色の付いたガラス
 * （Liquid Glass の `GlassButton`。`tinted`）。色は、升ごとに、置く側が渡す。
 * 中の絵と言葉の並べ方は、置く側が決める（言葉が 1 行の、ふつうの押す物は `Button`）。
 */
export function PadButton({ label, tint, busy = false, className, children, ...rest }: Props) {
  return (
    <GlassButton
      material="tinted"
      aria-label={label}
      aria-busy={busy || undefined}
      className={cx(
        // ライブラリの大きさ（px・1 行）を、絵と名前を縦に積む、大きな升の形に直す
        "relative aspect-[4/3] h-auto! w-full flex-col gap-1! whitespace-normal! rounded-card p-3! font-display font-extrabold text-ink sm:aspect-square",
        tint,
        "aria-busy:opacity-100!",
        className,
      )}
      {...rest}
    >
      {children}
    </GlassButton>
  );
}
