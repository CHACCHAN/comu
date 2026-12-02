import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";
import { Item, Stagger } from "./motion";

/**
 * 細い線で区切った、ひと続きの一覧（クライアント。ふつうの Web の表の形）。行は `LineRow`。
 * 1 件ずつがカードになる `ListRow` と違い、全体で 1 つの枠になる。
 */
export function LineList({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <Stagger
      as="ul"
      className={cx(
        "flex flex-col border border-line bg-surface [&>*+*]:border-line [&>*+*]:border-t",
        className,
      )}
      {...rest}
    >
      {children}
    </Stagger>
  );
}

/**
 * 一覧の 1 行。左に名前（`title`）と、いまの様子（`detail`）。右の端に、その行の操作（`action`）。
 * `hint` は、様子の下に添える短い 1 行（押せない訳）。`off` は、いま使えない物（様子の字を、薄くする）。
 * `note` は、行のすぐ下に出す知らせ（失敗の訳など）。
 * `stack` は、操作が 2 つある行。狭い画面では、操作を、名前の下の段に回して、幅いっぱいに並べる
 * （名前の欄が、狭くなりすぎないように）。広い画面では、右の端に並ぶ。`"always"` は、広い画面でも、下の段のまま
 * （操作が 3 つある行・幅の決まったダイアログの中の行）。
 * 読み上げでは、名前が行の名前、いまの様子が行の説明になる（キオスクの `ObjectCard` と同じ）。
 * `onOpen` を渡すと、行の全部が 1 つのボタンになり、右に「進む」の印が出る（部屋の一覧・設定の項目）。
 * 読み上げる名前は `label`（無ければ、行の中身）、いまの様子が、その説明。`action`・`stack`・`note` は、使わない。
 * `aside` は、押して進む行の、「進む」の印の手前に置く小さな物（部屋の画像）。
 */
export function LineRow({
  title,
  detail,
  hint,
  action,
  stack = false,
  off = false,
  note,
  onOpen,
  label,
  aside,
}: {
  title: ReactNode;
  detail?: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  stack?: boolean | "always";
  off?: boolean;
  note?: ReactNode;
  onOpen?: () => void;
  label?: string;
  aside?: ReactNode;
}) {
  const titleId = useId();
  const detailId = useId();
  const described = detail != null && detail !== false;
  const words = (
    <span
      className={cx(
        "flex min-w-0 flex-1 flex-col items-start gap-0.5",
        stack === true && "basis-full md:basis-0",
        stack === "always" && "basis-full",
      )}
    >
      <span
        id={titleId}
        className={cx(
          "max-w-full font-display text-lg font-bold leading-snug",
          // 押して進む行の名前は、折らない（入らない時は「…」）。文字サイズ「大」の狭い画面では、字を 1 段小さくする
          onOpen && "truncate large-text:max-md:text-base",
        )}
      >
        {title}
      </span>
      {described && (
        <span
          id={detailId}
          className={cx(
            "flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-base leading-snug",
            off ? "text-ink-soft" : "text-ink",
          )}
        >
          {detail}
        </span>
      )}
      {hint && <span className="max-w-full text-base leading-snug text-ink-soft">{hint}</span>}
    </span>
  );
  if (onOpen) {
    return (
      <Item as="li" className="list-none">
        <button
          type="button"
          aria-label={label}
          aria-describedby={described ? detailId : undefined}
          onClick={onOpen}
          className="pressable flex min-h-16 w-full items-center gap-3 py-2.5 pr-3 pl-4 text-left hover:bg-frame-wash md:pr-4 md:pl-5"
        >
          {words}
          {aside}
          <ChevronRightIcon className="size-6 shrink-0 text-ink-soft" />
        </button>
      </Item>
    );
  }
  return (
    <Item as="li" className="list-none">
      <article aria-labelledby={titleId} aria-describedby={described ? detailId : undefined}>
        <div
          className={cx(
            "flex min-h-16 items-center gap-x-3 gap-y-3 pr-3 pl-4 md:pr-4 md:pl-5",
            stack === true && "flex-wrap py-3.5 md:flex-nowrap md:py-2.5",
            stack === "always" && "flex-wrap py-3.5",
            !stack && "py-2.5",
          )}
        >
          {words}
          {stack ? (
            <span
              className={cx(
                "flex w-full flex-wrap gap-2 [&>*]:flex-1",
                stack === "always"
                  ? "sm:[&>*]:flex-none"
                  : "md:w-auto md:shrink-0 md:flex-nowrap md:[&>*]:flex-none",
              )}
            >
              {action}
            </span>
          ) : (
            action
          )}
        </div>
        {note && <div className="px-4 pb-3 md:px-5">{note}</div>}
      </article>
    </Item>
  );
}
