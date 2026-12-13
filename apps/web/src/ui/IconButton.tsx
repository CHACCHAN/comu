import { type ButtonHTMLAttributes, useContext } from "react";
import { GlassButton } from "../liquid-glass";
import "./glass-rules";
import { cx } from "./cx";
import { OnPane } from "./on-pane";

/**
 * 色。`clear` は透明なガラス、`lamp` は灯りの色のガラス（止めてある・切ってある事を、色と印の両方で言う時）。
 * `answer`（緑）と `hangup`（赤）は、通話の操作にだけ使う（出る／出ない・切る）。
 * `band` は、通話の暗い帯（`bg-band`）の上の、うすい色のガラス。後ろを映さない
 * （画面をおおうダイアログの中では、`clear` を使わない。下に書いた訳）。
 */
type Tone = "clear" | "band" | "lamp" | "answer" | "hangup";

const TINTED: Partial<Record<Tone, string>> = {
  band: "bg-on-band/20 text-on-band",
  lamp: "bg-lamp text-on-lamp",
  answer: "bg-answer text-on-answer",
  hangup: "bg-hangup text-on-hangup",
};

/**
 * 大きさ。`md` は 3.5rem（壁のタブレットでは 4rem）。`xl` は、その画面の主役（呼び出しに出る・出ない）で、
 * 5.5rem（壁のタブレットでは 7rem）。中の絵の大きさも、ここで決める。
 */
type Size = "md" | "xl";

const SIZE: Record<Size, string> = {
  md: "size-14! kiosk:size-16! [&_svg]:size-7!",
  xl: "size-22! kiosk:size-28! [&_svg]:size-9! kiosk:[&_svg]:size-11!",
};

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "aria-label"> & {
  /** 読み上げの名前（絵だけなので、必ず要る）。 */
  label: string;
  tone?: Tone;
  size?: Size;
  onClick?: (event: React.MouseEvent<HTMLElement>) => unknown;
};

/**
 * 絵だけの、丸い押す物（iOS の、映像のまわりの丸いボタンの形。首振りの矢印・マイクと映像の入り切り・呼び出しに出る／出ない）。
 * 言葉を添える時は、置く側が、すぐ下に置く（丸の下に言葉）。
 * 形は、Liquid Glass UI のボタン（`src/liquid-glass/`）の、丸いガラス。大きさは、部品が、側の印で変える。
 * 言葉が中にある押す物は `Button`。
 *
 * 映像の上に置く時は、まわりに `data-theme="dark"` を付ける（暗いガラスに、白い絵になる。明るい画面でも、映像の上で読める）。
 * ガラスは、映像（WebRTC の `<video>`）を映さない（後ろを描き直し続ける `live` は、数が増えると、映像ごと遅くなる）。
 *
 * 透明なガラス（`clear`）は、ライブラリが、ページを自分で描いた絵を、後ろとして曲げて見せる。その絵は、
 * いちばん上の層（開いた `<dialog>`）を知らないので、画面をおおうダイアログの中に置くと、下に隠れているページの物
 * （下のタブの帯など）が、ガラスの中にうっすら写る。そういう所では、色の付いたガラス（`band` など）を使う
 * （`OnPane` の中では、`clear` も、すっかり覆う）。
 */
export function IconButton({
  label,
  tone = "clear",
  size = "md",
  type = "button",
  className,
  children,
  ...rest
}: Props) {
  const tinted = TINTED[tone];
  // ガラスの板・画面をおおうダイアログの中の透明なガラスは、すっかり覆う（`Button` と同じ。`on-pane.ts`）
  const onPane = useContext(OnPane);
  return (
    <GlassButton
      type={type}
      aria-label={label}
      material={tinted ? "tinted" : "clear"}
      tint={onPane && !tinted ? 1 : undefined}
      className={cx(
        "px-0!",
        SIZE[size],
        // 動かしている間（押せないが、いま働いている物）は、薄くしない
        "aria-busy:opacity-100!",
        tinted,
        className,
      )}
      {...rest}
    >
      {children}
    </GlassButton>
  );
}
