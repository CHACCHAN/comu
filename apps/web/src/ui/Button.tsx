import { type ButtonHTMLAttributes, type ReactElement, useContext } from "react";
import { GlassButton } from "../liquid-glass";
import "./glass-rules";
import { cx } from "./cx";
import { OnPane } from "./on-pane";
import { Spinner } from "./Spinner";

/**
 * ボタンの色。色には役目がある（index.css の頭を参照）:
 *   primary       黄。その面・その画面で、いちばんしてほしい事（呼び出す・保存する・登録する）。1 つの面に 1 つ
 *   secondary     透明なガラス。そのほかの操作（やめる・もう一度試す）
 *   frame         骨組みの色。次へ進む・選ぶ（骨組みの操作）
 *   quiet         うすいガラスの小さいボタン。行の端に置く操作（変更）
 *   danger        赤。「削除する」の確かめだけ
 *   danger-quiet  うすいガラスに赤い字の小さいボタン。削除へ進む入口
 *   answer        緑。通話に出る・入る。通話の操作にだけ使う
 *   hangup        赤。通話を切る・出ない。通話の操作にだけ使う
 */
type Variant =
  | "primary"
  | "secondary"
  | "frame"
  | "quiet"
  | "danger"
  | "danger-quiet"
  | "answer"
  | "hangup";
type Size = "md" | "lg" | "big" | "xl";

/**
 * 色の付いたガラス（Liquid Glass の `material="tinted"`）。色は、ボタンの地の class から、ライブラリが読む。
 * 無い物は、透明なガラス（`clear`。後ろの面を曲げて映す。字の色は、ガラスが、自分の明るさに合わせて決める）。
 */
const TINTED: Partial<Record<Variant, string>> = {
  primary: "bg-sun text-on-sun",
  frame: "bg-frame text-on-frame",
  danger: "bg-danger text-on-danger",
  answer: "bg-answer text-on-answer",
  hangup: "bg-hangup text-on-hangup",
};

/** 透明なガラスの、後ろをどれだけ覆うか（0〜1）。小さい操作は、うすくして、主役より静かにする。 */
const CLEAR_TINT: Partial<Record<Variant, number>> = {
  secondary: 0.6,
  quiet: 0.35,
  "danger-quiet": 0.35,
};
/**
 * ガラスの板（`Dialog`）の中の、透明なガラスの覆い。板の中のガラスは、板ではなく、板の後ろのページを映すので、
 * うすいままだと、後ろのページの字が、ボタンの字に重なる（`on-pane.ts`）。すっかり覆って、読めるようにする（縁の光と影は、ガラスのまま）。
 */
const PANE_TINT = 1;

/**
 * 大きさ。ライブラリの大きさ（px）は使わず、rem で決め直す（「文字サイズ」で、根の字と一緒に大きくなる。
 * 壁のタブレットでは、押す所 4rem・主役 5.5rem。利用者が決めた）。`!` は、ライブラリの class より強く効かせるため。
 * 広い画面（`md:` から）では、どれも 4rem 以上（クライアントのパソコンでは、glass.css が 3rem に塗り替える）。スマホでは 3rem 以上。
 * 中の絵の大きさも、ここで決める（画面のファイルでは書かない）。
 */
const SIZE: Record<Size, string> = {
  md: "h-auto! min-h-touch gap-2! px-6! text-base! [&_svg]:size-6! md:min-h-touch-lg md:gap-2.5! md:px-7! md:text-lg!",
  lg: "h-auto! min-h-touch-lg gap-2.5! px-6! text-lg! [&_svg]:size-7! md:px-8! md:text-xl!",
  // その面の主役（呼ぶ・映す）。スマホでは `lg`、広い画面では `xl` の大きさ
  big: "h-auto! min-h-touch-lg gap-2.5! px-5! text-xl! [&_svg]:size-7! md:min-h-touch-xl md:gap-3! md:px-6! md:text-2xl! md:[&_svg]:size-9!",
  // 壁のタブレットの「出る」「切る」・その画面の主役
  xl: "h-auto! min-h-touch-xl gap-3! px-10! text-2xl! [&_svg]:size-8!",
};

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  /** 返事を待っている間。押せなくして、くるくるを出す。 */
  busy?: boolean;
  /**
   * ボタンの形を、中の 1 つの要素（`<a>`・`<Link>`）に載せる。行き先へ移る物を、ボタンに見せる時。
   * 中身は、その要素の中身。
   */
  asChild?: boolean;
  /** Promise を返すと、終わるまで、もう 1 度は押せない（ライブラリがする）。 */
  onClick?: (event: React.MouseEvent<HTMLElement>) => unknown;
};

/**
 * 押す物。形は、Liquid Glass UI のボタン（`src/liquid-glass/`。丸薬の形のガラス。指の下でふくらみ、押すと大きくなる）。
 * WebGL2 が無い端末・ガラスが描かれる前は、ライブラリが、同じ形の CSS の見た目を出す。
 * 指で押す端末が主なので、どの大きさも高さ 3rem 以上。言葉は 1 行（折らない）。
 */
export function Button({
  variant = "secondary",
  size = "md",
  block = false,
  busy = false,
  asChild = false,
  type = "button",
  disabled,
  className,
  children,
  ...rest
}: Props) {
  const tinted = TINTED[variant];
  const onPane = useContext(OnPane);
  const tint = onPane && !tinted ? PANE_TINT : CLEAR_TINT[variant];
  const look = cx(
    "font-bold leading-tight",
    tinted,
    variant === "danger-quiet" && "text-danger!",
    SIZE[size],
    // 壁のタブレットでは、その面の主役は 5.5rem 以上（部品は 1 つ。大きさだけを、側の印で変える）
    variant === "primary" && "kiosk:min-h-touch-xl",
    block && "w-full",
    className,
  );
  if (asChild) {
    return (
      <GlassButton asChild material={tinted ? "tinted" : "clear"} tint={tint} className={look}>
        {children as ReactElement}
      </GlassButton>
    );
  }
  return (
    <GlassButton
      type={type}
      material={tinted ? "tinted" : "clear"}
      tint={tint}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={look}
      {...rest}
    >
      {busy && <Spinner />}
      {children}
    </GlassButton>
  );
}
