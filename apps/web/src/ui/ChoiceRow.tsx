import { type ReactNode, useId, useRef } from "react";
import { WARM_WELL } from "./Card";
import { cx } from "./cx";
import { CheckIcon } from "./icons";

/**
 * 選ぶ並びの 1 件（1 つを選ぶラジオか、いくつも選べるチェック）。一覧の 1 件（`ListRow`）と同じ形で、左に、選んだ印の丸。
 * `picture` を渡すと、その右に、小さな絵の窓が付く（部屋・すること）。行のどこを押しても選べる。
 * 選んである行は、骨組みの色の縁と、チェックの印。選べない行（`disabled`）は、形は変えず、薄くして、訳を `detail` で言う。
 * 本物の入力は、見えないまま、行に重ねてある（キーボード・読み上げは、ふつうのラジオ・チェックと同じ）。
 * 読み上げる名前は、`label` があればそれ（`detail` は、その説明）、無ければ行の言葉（名前と 1 言）。
 * `action` は、行の右に置く、選ぶのとは別の操作（「聞く」）。
 * クライアント（ふつうの Web の形）では、平らで四角い行になる（細い線の枠。`ChoiceList` に並べると、線で区切った 1 つの表になる）。
 * `pictureOn="kiosk"` の絵は、クライアントでは出さない（名前から選んだ部屋の絵。クライアントの面には、置かない決まり）。
 */
export function ChoiceRow({
  as: Tag = "li",
  type = "radio",
  group,
  label,
  title,
  detail,
  checked,
  disabled = false,
  onChoose,
  picture,
  pictureOn = "both",
  lit = false,
  action,
}: {
  /** `<ul>` の中に並べない時は `div`。 */
  as?: "li" | "div";
  type?: "radio" | "checkbox";
  /** ラジオの組の名前（同じ並びの行は、同じ名前）。 */
  group?: string;
  /** 入力の名前（読み上げる）。 */
  label?: string;
  /** 見せる名前（`label` と違う時。部屋は表札）。 */
  title?: ReactNode;
  /** 名前の下の 1 言（様子・補足・選べない訳）。 */
  detail?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChoose: (checked: boolean) => void;
  /** 絵。大きさは、窓の高さに対する割合で書く（`h-[70%] w-auto`）。窓の大きさは、この型が決める。 */
  picture?: ReactNode;
  /** 絵を出す側。`kiosk` は、キオスクだけ。 */
  pictureOn?: "both" | "kiosk";
  /** つながっている（絵の窓が、あたたかい色になる）。 */
  lit?: boolean;
  action?: ReactNode;
}) {
  const detailId = useId();
  const seen = useRef({ checked, changed: false });
  if (seen.current.checked !== checked) seen.current = { checked, changed: true };
  return (
    <Tag
      className={cx(
        "flex min-h-16 list-none items-center gap-3 rounded-md border-[0.12rem] py-2 pr-2 pl-3 transition-colors duration-150 md:min-h-20 md:gap-4 md:pr-3 md:pl-4",
        "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2",
        "client:min-h-14 client:rounded-none client:border client:md:min-h-16",
        disabled
          ? "border-transparent bg-well client:border-line client:bg-transparent"
          : checked
            ? "border-frame bg-frame-wash client:z-10"
            : "border-line-strong bg-surface client:border-line",
      )}
    >
      <label
        className={cx(
          "relative isolate flex min-h-touch min-w-0 flex-1 items-center gap-3 md:gap-4",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        )}
      >
        <input
          type={type}
          name={group}
          aria-label={label}
          aria-describedby={label !== undefined && detail ? detailId : undefined}
          className="absolute inset-0 z-10 size-full cursor-[inherit] opacity-0"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChoose(event.target.checked)}
        />
        <span
          aria-hidden="true"
          className={cx(
            "flex size-7 shrink-0 items-center justify-center rounded-full border-[0.12rem] md:size-8 client:size-6 client:border client:md:size-6",
            // クライアントでは、丸い角が四角になる（チェックは四角のまま）。1 つを選ぶ印は、どちらの側でも丸
            type === "radio" && "client:rounded-[50%]",
            disabled
              ? "border-line-strong opacity-50"
              : checked
                ? "border-frame bg-frame text-on-frame"
                : "border-line-strong bg-surface",
          )}
        >
          {checked && <CheckIcon className="size-5 animate-pop" />}
        </span>
        {picture && (
          <span
            aria-hidden="true"
            className={cx(
              "relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm md:h-14 md:w-20 client:size-10 client:rounded-none client:md:size-11",
              pictureOn === "kiosk" && "client:hidden",
              // 選んだ行・選べない行の地は、くぼみと同じ色なので、窓は面の色にして、見えるようにする
              checked || disabled ? "bg-surface" : "bg-well",
              disabled && "opacity-60",
            )}
          >
            <span
              className={cx(
                "absolute inset-0 transition-opacity duration-500",
                WARM_WELL,
                lit ? "opacity-100" : "opacity-0",
              )}
            />
            {/* 選んだ時に、絵が 1 度だけ跳ねる（最初から選んである物は、動かさない） */}
            <span
              key={String(checked)}
              className={cx(
                "relative flex size-full items-center justify-center",
                checked && seen.current.changed && "animate-hop",
              )}
            >
              {picture}
            </span>
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <span
            className={cx(
              "flex max-w-full font-display text-lg font-extrabold leading-snug md:text-xl client:font-bold client:md:text-lg",
              disabled && "text-ink-soft",
            )}
          >
            {title ?? label}
          </span>
          {detail && (
            <span
              id={detailId}
              className={cx(
                "text-balance text-base leading-snug md:text-lg client:md:text-base",
                disabled || !checked ? "text-ink-soft" : "text-ink",
              )}
            >
              {detail}
            </span>
          )}
        </span>
      </label>
      {action}
    </Tag>
  );
}

/**
 * 選ぶ行（`ChoiceRow`）の並び。キオスクでは、間を空けて並べる。クライアントでは、行の枠を重ねて、細い線で区切った 1 つの表にする。
 * `columns={2}` は、広い画面で 2 列（スマホは、いつも 1 列）。`<ul>` にする時は `as="ul"`。
 * 行を、動きの部品（`Item`）で包んで並べてもよい（重ねるのは、この並びの直の子）。
 */
export function ChoiceList({
  as: Tag = "div",
  columns = 1,
  className,
  children,
  ...rest
}: {
  as?: "div" | "ul";
  columns?: 1 | 2;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <Tag className={cx(choiceList(columns), className)} {...rest}>
      {children}
    </Tag>
  );
}

/** `ChoiceList` の並べ方の class（動きの部品 `Stagger` に、そのまま渡す時に使う）。 */
export function choiceList(columns: 1 | 2 = 1): string {
  return cx(
    "grid gap-2",
    columns === 2 && "sm:grid-cols-2 sm:gap-3",
    // クライアント: すき間を無くし、隣どうしの枠を 1 本に重ねる（選んだ行の縁は、上に出す）
    "client:gap-0 client:pt-px client:pl-px client:[&>*]:-mt-px client:[&>*]:-ml-px client:[&>*]:relative client:[&>*:has(:checked)]:z-10",
  );
}
