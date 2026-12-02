import { type ReactNode, useId } from "react";
import { CARD } from "./Card";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";
import { Item } from "./motion";

/**
 * 一覧の 1 件（部屋・人・端末・設定の項目・音）。左に小さな印か絵、中に名前と、様子の 1 言、右に操作 1 つ。
 *   `tone="well"`    … カードの中に並べる行（くぼみの色）
 *   `tone="surface"` … 地の上に、そのまま並べる行（カードと同じ白い面）
 * `onOpen` を渡すと、行の全部が 1 つのボタンになり、右に「進む」の印が出る（読み上げる名前は `label`、様子がその説明）。
 * できない物（つながらない・置けない）は `off`。形は変えず、薄くして、訳を `detail` で言う。
 * `<Stagger as="ul">` の中に並べると、増えた・減った・並びが変わった時に動く。
 */
export function ListRow({
  icon,
  title,
  detail,
  badge,
  action,
  tone = "well",
  off = false,
  onOpen,
  label,
}: {
  /** 左の印か、小さな絵。 */
  icon?: ReactNode;
  /** 名前（部屋は表札）。 */
  title: ReactNode;
  /** 様子の 1 言か、補足。 */
  detail?: ReactNode;
  /** 名前の横に付ける印（「この端末」など）。幅が足りなければ、名前の下に回る。 */
  badge?: ReactNode;
  /** 右の操作（`onOpen` の時は、置かない）。 */
  action?: ReactNode;
  tone?: "well" | "surface";
  off?: boolean;
  onOpen?: () => void;
  /** `onOpen` の時の、ボタンの名前。 */
  label?: string;
}) {
  const detailId = useId();
  const shape = cx(
    "flex min-h-16 w-full items-center gap-3 text-left md:min-h-20 md:gap-4",
    tone === "well"
      ? "rounded-md bg-well px-3 py-2.5 md:px-5"
      : cx(CARD, "p-3 pr-4 md:p-4 md:pr-5"),
  );
  const body = (
    <>
      {icon && <span className={cx("flex shrink-0", off && "opacity-60")}>{icon}</span>}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span className="flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-extrabold leading-snug md:text-xl">
          {title}
          {badge}
        </span>
        {detail && (
          <span
            id={detailId}
            className={cx(
              "flex max-w-full items-center gap-2 text-base leading-snug md:text-lg",
              off ? "text-ink-soft" : "text-ink",
            )}
          >
            {detail}
          </span>
        )}
      </span>
      {onOpen ? <ChevronRightIcon className="size-7 shrink-0 text-ink-soft" /> : action}
    </>
  );
  return (
    <Item as="li" className="list-none">
      {onOpen ? (
        <button
          type="button"
          aria-label={label}
          aria-describedby={detail ? detailId : undefined}
          onClick={onOpen}
          className={cx("pressable", shape)}
        >
          {body}
        </button>
      ) : (
        <div className={shape}>{body}</div>
      )}
    </Item>
  );
}
