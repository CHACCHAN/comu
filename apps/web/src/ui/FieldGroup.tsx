import { Children, isValidElement, type ReactNode, useContext, useId } from "react";
import { InPanel, PANEL } from "./Card";
import { cx } from "./cx";
import { FieldError, FORM_LABEL, FORM_NOTE } from "./Field";

/**
 * 入力の組の面の中の 1 行。行の余白は、ここで取る（中の欄は、自分の面も、左右の余白も持たない）。
 * 行の間は、細い線（左は、字の始まりに揃える。右の端まで）。端まで広げる物（選ぶ行の並び＝`data-bleed`）の行は、余白を取らない。
 */
const ROW = cx(
  "relative min-w-0 px-4 py-2.5 md:px-5 [&:has(>[data-bleed])]:p-0",
  "[[data-row]~&]:before:absolute [[data-row]~&]:before:top-0 [[data-row]~&]:before:right-0 [[data-row]~&]:before:left-4 [[data-row]~&]:before:h-px [[data-row]~&]:before:bg-line md:[[data-row]~&]:before:left-5",
);

/** 見えない物（ファイルを選ぶ入力など）か。行にしない。 */
function unseen(child: ReactNode): boolean {
  if (!isValidElement<{ className?: string; hidden?: boolean }>(child)) return false;
  return child.props.hidden === true || /(^|\s)sr-only(\s|$)/.test(child.props.className ?? "");
}

/**
 * 入力の組（同じ事に関わる欄・行・ボタンを、1 つにまとめる）。形は、iOS の「設定」の、行のまとまり（inset grouped list）:
 * 丸い面 1 つに、中の物（直の子）が、1 行ずつ並ぶ（行の間は、細い線）。`legend` は、組の名前（読み上げる）。
 *   `tone="well"`  … 丸い面にまとめる
 *   `tone="lamp"`  … 気づいてほしい設定が入っている間（灯りの色の面）
 *   `tone="plain"` … 面にしない（中に、面を持つ物＝選ぶ行の並びなどを置く時。面を重ねない）
 * `showLegend` で、名前を、面の外の左上に、小さめの字で見せる。`hint` は、その下の 1 言。`error` は、組の誤り（下に、吹き出しで出す）。
 * `after` は、面の下に添える物（その組についての知らせ。面の中に置くと、箱の中の箱になるので、外に出す）。
 * 面の中に、もう 1 つ組を置いた時は、中の組は、面にならない（面の中の 1 行になる）。
 */
export function FieldGroup({
  legend,
  showLegend = false,
  hint,
  error,
  tone = "well",
  after,
  children,
}: {
  legend: string;
  showLegend?: boolean;
  hint?: ReactNode;
  error?: string;
  tone?: "well" | "lamp" | "plain";
  after?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  // 面の中に置いた組は、面にしない（面の中の 1 行になる）
  const inside = useContext(InPanel);
  const plain = tone === "plain" || inside;
  return (
    <fieldset
      aria-describedby={cx(hint ? `${id}-hint` : null, error ? `${id}-error` : null) || undefined}
      className="flex min-w-0 flex-col gap-1.5"
    >
      {/* legend は、そのままでは fieldset の枠の上に載るので、並びの中に置くために float で外す */}
      <legend
        className={showLegend ? cx(FORM_LABEL, "float-left w-full", inside && "px-0!") : "sr-only"}
      >
        {legend}
      </legend>
      {hint && (
        <p id={`${id}-hint`} className={cx(FORM_NOTE, !inside && "px-4 md:px-5")}>
          {hint}
        </p>
      )}
      {plain ? (
        <div className="flex min-w-0 flex-col gap-3">{children}</div>
      ) : (
        <InPanel value={true}>
          <div
            className={cx(
              "flex min-w-0 flex-col overflow-hidden transition-colors duration-300",
              tone === "lamp" ? "rounded-card bg-lamp-wash ring-1 ring-lamp" : PANEL,
            )}
          >
            {Children.toArray(children).map((child, index) =>
              unseen(child) ? (
                child
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: 行は、置いた順のまま（並べ替えない）
                <div key={index} data-row="" className={ROW}>
                  {child}
                </div>
              ),
            )}
          </div>
        </InPanel>
      )}
      {after && <div className="flex min-w-0 flex-col gap-3 pt-1.5 empty:hidden">{after}</div>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  );
}
