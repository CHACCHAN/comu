import { createContext, type ReactNode, useContext, useId } from "react";
import { InPanel, PANEL } from "./Card";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";
import { Item, Stagger } from "./motion";

/** 詰めた一覧の中か（`LineList` の `dense`）。中の行は、キオスクでも、字と上下の余白を大きくしない。 */
const Dense = createContext(false);

/**
 * 行のまとまり（iOS の「設定」の inset grouped list。キオスクも、クライアントも）: 丸い面 1 つに、行（`LineRow`）を並べ、
 * 行の間を、細い線で区切る。線は、字の始まりから右の端まで（左は、字に揃えて引っ込める。面の端から端までは引かない）。
 * 面の中（`PageCell` などの `InPanel`）に置いた時は、自分の面を持たず、行の線だけになる（面の中に、面を重ねない。
 * 行の左右の余白は、外の面が取る）。面は、角で中身を切らない（切ると、行の中のガラスのボタンの縁と、キーボードの枠まで切れる）。
 * `dense` は、狭い所（キオスクのホームの升の中）に置く一覧。キオスクでも、行を、クライアントと同じ大きさのままにする
 * （升の高さに合わせて、出す行の数を決めているので）。
 */
export function LineList({
  children,
  className,
  dense = false,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  dense?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const flush = useContext(InPanel);
  return (
    <Dense.Provider value={dense}>
      <Stagger
        as="ul"
        className={cx(
          "flex flex-col",
          // 面の中では、見出しと 1 行目の間にも、線を 1 本
          flush ? "border-line border-t" : PANEL,
          className,
        )}
        {...rest}
      >
        {children}
      </Stagger>
    </Dense.Provider>
  );
}

/**
 * 一覧の 1 行。左に名前（`title`）と、いまの様子（`detail`）。右の端に、その行の操作（`action`）。
 * `hint` は、様子の下に添える短い 1 行（押せない訳）。`off` は、いま使えない物（様子の字を、薄くする）。
 * `note` は、行のすぐ下に出す知らせ（失敗の訳など）。
 * `stack` は、操作が 2 つある行。狭い画面では、操作を、名前の下の段に回して、幅いっぱいに並べる
 * （名前の欄が、狭くなりすぎないように）。広い画面では、右の端に並ぶ。`"always"` は、広い画面でも、下の段のまま
 * （操作が 3 つある行・幅の決まったダイアログの中の行）。
 * 読み上げでは、名前が行の名前、いまの様子が行の説明になる。
 * `onOpen` を渡すと、行の全部が 1 つのボタンになり、右に「進む」の印が出る（部屋の一覧・設定の項目）。
 * 読み上げる名前は `label`（無ければ、行の中身）、いまの様子が、その説明。`action`・`stack`・`note` は、使わない。
 * `aside` は、押して進む行の、「進む」の印の手前に置く小さな物（部屋の画像）。
 * キオスク（壁のタブレット）では、2 m 離れても読めるように、字を 1 段大きくし、行の上下を空ける。`stack` の行は、
 * 縦に置いたタブレット（中身の幅が狭い）でも、操作を下の段に回す（右に並べるのは、横に置いた時＝`lg` から）。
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
  // キオスクの大きさ（2 m 離れて読める字・広い上下）。詰めた一覧の中では、付けない
  const big = !useContext(Dense);
  // 面の中の一覧の行は、左右の余白を取らない（外の面が取っている）
  const flush = useContext(InPanel);
  // 行の間の線（2 行目から、行の上に 1 本）。左は、字の始まりに揃える
  const row = cx(
    "relative list-none not-first:before:absolute not-first:before:top-0 not-first:before:right-0 not-first:before:h-px not-first:before:bg-line",
    flush
      ? "not-first:before:left-0"
      : cx(
          "not-first:before:left-4 md:not-first:before:left-5",
          big && "kiosk:not-first:before:left-6",
        ),
  );
  const detailId = useId();
  const described = detail != null && detail !== false;
  const words = (
    <span
      className={cx(
        "flex min-w-0 flex-1 flex-col items-start gap-0.5",
        stack === true && "basis-full md:basis-0 kiosk:basis-full kiosk:lg:basis-0",
        stack === "always" && "basis-full",
      )}
    >
      <span
        id={titleId}
        className={cx(
          "max-w-full font-display text-lg font-bold leading-snug",
          big && "kiosk:text-2xl",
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
            big && "kiosk:text-xl",
            off ? "text-ink-soft" : "text-ink",
          )}
        >
          {detail}
        </span>
      )}
      {hint && (
        <span
          className={cx("max-w-full text-base leading-snug text-ink-soft", big && "kiosk:text-lg")}
        >
          {hint}
        </span>
      )}
    </span>
  );
  if (onOpen) {
    return (
      // 押した時の色は、面の角に合わせる（一覧のいちばん上と下の行は、面と同じ丸み）
      <Item as="li" className={cx(row, !flush && "first:*:rounded-t-card last:*:rounded-b-card")}>
        <button
          type="button"
          aria-label={label}
          aria-describedby={described ? detailId : undefined}
          onClick={onOpen}
          className={cx(
            "flex min-h-16 items-center gap-3 py-2.5 text-left hover:bg-frame-wash active:bg-frame-wash",
            flush
              ? // 押した時の色を、字より少し外まで広げる（面の余白の中）
                "-mx-2 w-[calc(100%_+_1rem)] rounded-inset px-2"
              : "w-full pr-3 pl-4 md:pr-4 md:pl-5",
            big && "kiosk:gap-4 kiosk:py-4",
            big && !flush && "kiosk:pl-6",
          )}
        >
          {words}
          {aside}
          <ChevronRightIcon className="size-6 shrink-0 text-ink-soft" />
        </button>
      </Item>
    );
  }
  return (
    <Item as="li" className={row}>
      <article aria-labelledby={titleId} aria-describedby={described ? detailId : undefined}>
        <div
          className={cx(
            "flex min-h-16 items-center gap-x-3 gap-y-3",
            !flush && "pr-3 pl-4 md:pr-4 md:pl-5",
            stack === true && "flex-wrap py-3.5 md:flex-nowrap md:py-2.5",
            stack === true && "kiosk:flex-wrap kiosk:lg:flex-nowrap",
            stack === "always" && "flex-wrap py-3.5",
            !stack && "py-2.5",
            big && "kiosk:gap-x-4 kiosk:py-4",
            big && !flush && "kiosk:pl-6",
          )}
        >
          {words}
          {stack ? (
            <span
              className={cx(
                "flex w-full flex-wrap gap-2 [&>*]:flex-1",
                stack === "always"
                  ? "sm:[&>*]:flex-none"
                  : cx(
                      "md:w-auto md:shrink-0 md:flex-nowrap md:[&>*]:flex-none",
                      "kiosk:w-full kiosk:flex-wrap kiosk:[&>*]:flex-1",
                      "kiosk:lg:w-auto kiosk:lg:flex-nowrap kiosk:lg:[&>*]:flex-none",
                    ),
              )}
            >
              {action}
            </span>
          ) : (
            action
          )}
        </div>
        {note && (
          <div
            className={cx(
              "pb-3",
              !flush && "px-4 md:px-5",
              big && "kiosk:pb-4",
              big && !flush && "kiosk:px-6",
            )}
          >
            {note}
          </div>
        )}
      </article>
    </Item>
  );
}
