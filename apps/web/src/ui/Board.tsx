import type { CSSProperties, ReactNode, Ref } from "react";
import { cx } from "./cx";

/**
 * ます目の盤（ホームの配置を決める所）。画面と同じ形の、横 `columns`・縦 `rows` のます目の上に、物（`BoardPiece`）を置く。
 * 狭い画面では、盤を横に送る（ますが、指で押せる大きさを下回らないように）。
 * 高さは、ダイアログの全部（盤・説明・「保存する」）が、送らずに見える所まで。
 * キオスクの形は、くぼみの面。クライアントは、細い線の枠。
 */
export function Board({
  ref,
  label,
  columns,
  rows,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  label: string;
  columns: number;
  rows: number;
  children: ReactNode;
}) {
  return (
    <div className="-mx-1 shrink-0 overflow-x-auto px-1 pb-1">
      {/* biome-ignore lint/a11y/useSemanticElements: 盤は、物を並べる所。fieldset の枠や legend は要らない */}
      <div
        ref={ref}
        role="group"
        aria-label={label}
        className="relative h-[min(30rem,calc(92dvh-27rem))] min-h-[20rem] w-full min-w-[44rem] select-none overflow-hidden rounded-md bg-well client:rounded-none client:border client:border-line client:bg-ground"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 grid"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: columns * rows }, (_, cell) => cell).map((cell) => (
            <span key={cell} className="border-[0.03rem] border-line" />
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}

/** 離すと、ここに置かれる、という印（点線の枠）。 */
export function BoardGhost({ style }: { style: CSSProperties }) {
  return (
    <div aria-hidden="true" style={style} className="absolute p-1">
      <div className="size-full rounded-md border-[0.16rem] border-frame border-dashed bg-frame-wash client:rounded-none client:border-2" />
    </div>
  );
}

/** 盤の上の物の、置き場（ますの中の余白）。`held` は、つかんでいる間（ほかの物の上に出す）。 */
export function boardSlot(held: boolean): string {
  return cx("absolute p-1", held && "z-10");
}

/**
 * 盤の上の物（白い板）。中に、つかむ所（`boardGrip`）・外すボタン（`BOARD_REMOVE`）・大きさのつまみ（`BOARD_RESIZE`）を重ねる。
 * `held` は、つかんでいる間（骨組みの色の枠）。`refused` は、いまの所には置けない時（うすくする）。
 */
export function BoardPiece({
  held,
  refused,
  style,
  children,
}: {
  held: boolean;
  refused: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      style={style}
      className={cx(
        "relative size-full rounded-md border-[0.09rem] bg-surface client:rounded-none client:border client:shadow-none",
        held
          ? "border-frame shadow-[var(--shadow-raised)] client:outline-2 client:outline-frame"
          : "border-line shadow-[var(--shadow-ledge)] client:border-line-strong",
        refused && "opacity-60",
      )}
    >
      {children}
    </div>
  );
}

/** 物の全体を覆う、つかむ所（ボタン）。 */
export function boardGrip(held: boolean): string {
  return cx(
    "absolute inset-0 flex touch-none flex-col items-center justify-center gap-1 rounded-md p-2 text-center client:rounded-none",
    held ? "cursor-grabbing" : "cursor-grab",
  );
}

/** つかむ所の中身: 上に、つかむ印と物の印。下に、物の名前。 */
export function BoardLabel({ icons, children }: { icons: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="flex items-center gap-1.5 text-ink-soft">{icons}</span>
      <span className="font-display font-extrabold leading-tight">{children}</span>
    </>
  );
}

/** 物の右上の、外すボタン。 */
export const BOARD_REMOVE =
  "pressable absolute top-0 right-0 flex size-touch items-center justify-center rounded-full text-ink-soft hover:bg-well active:bg-well";

/** 物の右下の、大きさを変えるつまみ。 */
export const BOARD_RESIZE =
  "absolute right-0 bottom-0 flex size-touch cursor-nwse-resize touch-none items-end justify-end rounded-md p-1.5 text-frame-ink";
