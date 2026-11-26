import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "danger-quiet";
type Size = "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary: "bg-ai text-on-ai hover:bg-ai-strong active:bg-ai-strong",
  secondary:
    "border-[1.5px] border-line-strong bg-surface text-ink hover:bg-ai-wash active:bg-ai-wash",
  quiet: "text-ai hover:bg-ai-wash active:bg-ai-wash",
  danger: "bg-danger text-on-danger hover:bg-danger-strong active:bg-danger-strong",
  "danger-quiet": "text-danger hover:bg-danger-wash active:bg-danger-wash",
};

const SIZE: Record<Size, string> = {
  md: "min-h-touch px-5 text-base",
  lg: "min-h-touch-lg px-7 text-lg",
};

/**
 * ボタンの見た目。`<a>` や `<Link>` をボタンに見せる時にも使う。
 * 指で押す端末が主なので、どの大きさも高さ 48px 以上。押している間は少し沈む。
 */
export function buttonClass(options: { variant?: Variant; size?: Size; block?: boolean } = {}) {
  const { variant = "secondary", size = "md", block = false } = options;
  return cx(
    "inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-md font-semibold leading-tight",
    "transition-[background-color,transform] duration-150 active:scale-[0.98]",
    "disabled:pointer-events-none disabled:opacity-50",
    VARIANT[variant],
    SIZE[size],
    block && "w-full",
  );
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  /** 返事を待っている間。押せなくして、くるくるを出す。 */
  busy?: boolean;
};

export function Button({
  variant,
  size,
  block,
  busy = false,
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
      {busy && <Spinner />}
      {children}
    </button>
  );
}
