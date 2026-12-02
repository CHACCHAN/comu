import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { FieldError } from "./Field";

/**
 * 入力の組（同じ事に関わる欄・行・ボタンを、1 つにまとめる）。`legend` は、組の名前（読み上げる）。
 *   `tone="well"`  … くぼみの面にまとめる（ダイアログの白い面の上に置く）
 *   `tone="lamp"`  … 気づいてほしい設定が入っている間（灯りの色の面）
 *   `tone="plain"` … 面にしない（中に、行やくぼみを並べる時。面を 3 段に重ねない）
 * `showLegend` で、名前を、欄のラベルと同じ字で見せる。`hint` は、その下の 1 言。`error` は、組の誤り（下に、吹き出しで出す）。
 */
export function FieldGroup({
  legend,
  showLegend = false,
  hint,
  error,
  tone = "well",
  children,
}: {
  legend: string;
  showLegend?: boolean;
  hint?: ReactNode;
  error?: string;
  tone?: "well" | "lamp" | "plain";
  children: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset
      aria-describedby={cx(hint ? `${id}-hint` : null, error ? `${id}-error` : null) || undefined}
      className={cx(
        "flex min-w-0 flex-col gap-3 md:gap-4",
        tone !== "plain" &&
          "rounded-md border-[0.09rem] px-3 py-3 transition-colors duration-300 md:px-4",
        // クライアント（ふつうの Web の形）: 塗らない。細い線の枠（気づいてほしい設定の間だけ、灯りの色）
        tone !== "plain" && "client:rounded-none client:border",
        tone === "well" && "border-transparent bg-well client:border-line client:bg-transparent",
        tone === "lamp" && "border-lamp bg-lamp-wash",
      )}
    >
      {/* legend は、そのままでは fieldset の枠の上に載るので、並びの中に置くために float で外す */}
      <legend
        className={
          showLegend
            ? "float-left w-full font-display font-extrabold md:text-lg client:font-bold client:md:text-base"
            : "sr-only"
        }
      >
        {legend}
      </legend>
      {hint && (
        <p
          id={`${id}-hint`}
          className={cx("text-sm text-ink-soft md:text-base", showLegend && "-mt-2 md:-mt-3")}
        >
          {hint}
        </p>
      )}
      {children}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  );
}
