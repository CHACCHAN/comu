import { type ReactNode, useContext, useId } from "react";
import { InPanel, PANEL, WARM_WELL } from "./Card";
import { cx } from "./cx";
import { CheckIcon } from "./icons";

/**
 * 選ぶ並びの 1 行（1 つを選ぶラジオか、いくつも選べるチェック）。形は、iOS の「設定」の、選ぶ行: 左に名前（と 1 言）、
 * 右の端に、選んだ印（✓）。`picture` を渡すと、名前の左に、小さな絵の窓が付く（部屋・すること）。行のどこを押しても選べる。
 * 選んである行は、うすい骨組みの色の地と、右の端の、骨組みの色の丸に ✓。選んでいない行は、同じ所に、空の丸（ここで選べる、の印）。
 * 選べない行（`disabled`）は、形は変えず、薄くして、訳を `detail` で言う。
 * 本物の入力は、見えないまま、行に重ねてある（キーボード・読み上げは、ふつうのラジオ・チェックと同じ）。
 * 読み上げる名前は、`label` があればそれ（`detail` は、その説明）、無ければ行の言葉（名前と 1 言）。
 * `action` は、行の右に置く、選ぶのとは別の操作（「聞く」）。
 * 並べる時は `ChoiceList` の中に置く（丸い面 1 つに、細い線で区切って並ぶ）。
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
  /** つながっている（絵の窓が、あたたかい色になる）。 */
  lit?: boolean;
  action?: ReactNode;
}) {
  const detailId = useId();
  return (
    <Tag
      className={cx(
        // 高さは、升いっぱい（2 列の並びで、となりの行のほうが高い時にも、選んだ色が、升の下まで届く）
        "flex h-full min-h-16 list-none items-center gap-3 py-2 pr-3 pl-4 transition-colors duration-150 md:pr-4 md:pl-5 kiosk:min-h-20",
        "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:-outline-offset-3",
        checked && !disabled && "bg-frame-wash",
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
        {picture && (
          <span
            aria-hidden="true"
            className={cx(
              "relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-inset",
              // 選んだ行の地は、くぼみに近い色なので、窓は面の色にして、見えるようにする
              checked && !disabled ? "bg-surface" : "bg-well",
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
            <span className="relative flex size-full items-center justify-center">{picture}</span>
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <span
            className={cx(
              "flex max-w-full font-bold font-display text-lg leading-snug kiosk:text-xl",
              disabled && "text-ink-soft",
            )}
          >
            {title ?? label}
          </span>
          {detail && (
            <span
              id={detailId}
              className={cx(
                "text-balance text-base leading-snug kiosk:text-lg",
                disabled || !checked ? "text-ink-soft" : "text-ink",
              )}
            >
              {detail}
            </span>
          )}
        </span>
        {/* 選んだ印。右の端に、骨組みの色の丸と ✓（選んでいない行は、空の丸） */}
        <span
          aria-hidden="true"
          className={cx(
            "flex size-7 shrink-0 items-center justify-center rounded-full kiosk:size-8",
            disabled
              ? "opacity-0"
              : checked
                ? "bg-frame text-on-frame"
                : "ring-1 ring-line-strong ring-inset",
          )}
        >
          {checked && <CheckIcon className="size-5 animate-pop kiosk:size-6" />}
        </span>
      </label>
      {action}
    </Tag>
  );
}

/**
 * 選ぶ行（`ChoiceRow`）の並び。丸い面 1 つに、行を、細い線で区切って並べる（iOS の「設定」の、行のまとまり）。
 * 入力の組（`FieldGroup` の面）の中に置いた時は、自分の面を持たず、組の面の端から端までの、行の並びになる。
 * `columns={2}` は、広い画面で 2 列（スマホは、いつも 1 列）。`<ul>` にする時は `as="ul"`。
 * 行を、動きの部品（`Item`）で包んで並べてもよい（線を引くのは、この並びの直の子）。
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
  const flush = useContext(InPanel);
  return (
    // 組の面の中では、行の余白を取らずに、面の端から端まで広げる（`FieldGroup` が `data-bleed` を見る）
    <Tag
      data-bleed={flush ? "" : undefined}
      className={cx(choiceList(columns, flush), className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * `ChoiceList` の並べ方の class（動きの部品 `Stagger` に、そのまま渡す時に使う）。
 * `flush` は、面の中に置く時（自分の面を持たない。面の角は、外の面が切る）。
 * 線は、直の子の、上と左に引き、並びの外へ 1px ずらして、外側の線を、面の角で切る（列がいくつでも、升の間にだけ線が残る）。
 */
export function choiceList(columns: 1 | 2 = 1, flush = false): string {
  return cx(
    "grid overflow-hidden",
    columns === 2 && "sm:grid-cols-2",
    !flush && PANEL,
    "[&>*]:-mt-px [&>*]:-ml-px [&>*]:border-line [&>*]:border-t [&>*]:border-l",
  );
}
