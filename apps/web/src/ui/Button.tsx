import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";
import { Spinner } from "./Spinner";

/**
 * ボタンの色。色には役目がある（index.css の頭を参照）:
 *   primary       黄。その面・その画面で、いちばんしてほしい事（呼び出す・保存する・登録する）。1 つの面に 1 つ
 *   secondary     白。そのほかの操作（やめる・もう一度試す）
 *   frame         骨組みの色。次へ進む・選ぶ（骨組みの操作）
 *   quiet         厚みの無い、青い字の小さいボタン。行の端に置く操作（変更）
 *   danger        赤。「削除する」の確かめだけ
 *   danger-quiet  厚みの無い、赤い字の小さいボタン。削除へ進む入口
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

/** 厚みのあるボタン（面が台に載っている。index.css の `.chunky`）。 */
const CHUNKY: Partial<Record<Variant, string>> = {
  primary: "tone-sun",
  secondary: "tone-surface",
  frame: "tone-frame",
  danger: "tone-danger",
  answer: "tone-answer",
  hangup: "tone-hangup",
};

/** 厚みの無い、細い枠だけのボタン。 */
const FLAT: Partial<Record<Variant, string>> = {
  quiet:
    "border-[0.12rem] border-line-strong bg-surface text-frame-ink hover:bg-frame-wash active:bg-frame-wash web:border",
  "danger-quiet":
    "border-[0.12rem] border-danger/55 bg-surface text-danger hover:bg-danger-wash active:bg-danger-wash web:border",
};

/**
 * 大きさ。広い画面（タブレット・パソコン。`md:` から）では、離れた所からでも押せるように、どれも 64px 以上にする。
 * スマホでは、48px 以上。
 */
const SIZE: Record<Size, string> = {
  md: "min-h-touch gap-2 px-6 text-base md:min-h-touch-lg md:gap-2.5 md:px-7 md:text-lg md:[--depth:0.34rem]",
  lg: "min-h-touch-lg gap-2.5 px-6 text-lg md:px-8 md:text-xl [--depth:0.34rem] md:[--depth:0.4rem]",
  // その面の主役（呼ぶ・映す）。スマホでは `lg`、広い画面では `xl` の大きさ。中の絵の大きさも、ここで決める
  big: "min-h-touch-lg gap-2.5 px-5 text-xl [--depth:0.34rem] [&>svg]:size-7 [&>svg]:shrink-0 md:min-h-touch-xl md:gap-3 md:px-6 md:text-2xl md:[--depth:0.45rem] md:[&>svg]:size-9",
  // 壁のタブレットの「出る」「切る」・その画面の主役
  xl: "min-h-touch-xl gap-3 px-10 text-2xl [--depth:0.45rem]",
};

/**
 * ボタンの見た目。`<a>` や `<Link>` をボタンに見せる時にも使う。
 * 指で押す端末が主なので、どの大きさも高さ 48px 以上。押している間は台へ沈み、離すと跳ねて戻る。
 * 厚みのあるボタンは、台の分だけ下に余白（margin）を持つ。
 */
export function buttonClass(options: { variant?: Variant; size?: Size; block?: boolean } = {}) {
  const { variant = "secondary", size = "md", block = false } = options;
  const chunky = CHUNKY[variant];
  return cx(
    "inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-extrabold leading-tight",
    chunky ? cx("chunky", chunky) : cx("pressable", FLAT[variant]),
    "disabled:pointer-events-none disabled:opacity-50",
    SIZE[size],
    // 壁のタブレットでは、その面の主役は 5.5rem 以上（部品は 1 つ。大きさだけを、側の印で変える）
    variant === "primary" && "kiosk:min-h-touch-xl",
    block && "w-full",
  );
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  /** 返事を待っている間。押せなくして、くるくるを出す。 */
  busy?: boolean;
  /** ときどき、つやが走る。その画面の主役の、黄のボタン 1 つだけに付ける。 */
  shine?: boolean;
};

export function Button({
  variant,
  size,
  block,
  busy = false,
  shine = false,
  type = "button",
  disabled,
  className,
  children,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(buttonClass({ variant, size, block }), className)}
      {...rest}
    >
      {shine && !disabled && !busy && <span aria-hidden="true" className="shine" />}
      {busy && <Spinner />}
      {children}
    </button>
  );
}
