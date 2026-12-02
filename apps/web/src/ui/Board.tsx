import { type CSSProperties, type ReactNode, type Ref, useId } from "react";
import { cx } from "./cx";
import { ChoiceCell, ChoiceWaiting } from "./PictureChoices";

/** ます目の上の場所（左上のますと、幅・高さ。0 から）を、盤の中の割合にする。 */
export function boardRect(
  columns: number,
  rows: number,
  place: { x: number; y: number; w: number; h: number },
): CSSProperties {
  return {
    left: `${(place.x / columns) * 100}%`,
    top: `${(place.y / rows) * 100}%`,
    width: `${(place.w / columns) * 100}%`,
    height: `${(place.h / rows) * 100}%`,
  };
}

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

/** 盤の見本に置く物 1 つ（ます目の上の場所と、印と名前）。 */
export type BoardPreviewPiece = {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  icon: ReactNode;
  name: string;
};

/**
 * 盤の小さな見本（配置の案）。物は、平らな板に、小さな印と名前（入らない名前は「…」）。
 * 押す所は無く、読み上げにも出さない（物の名前と場所は、選ぶ所が、言葉で言う）。親の升いっぱいに広がる。
 */
export function BoardPreview({
  columns,
  rows,
  pieces,
}: {
  columns: number;
  rows: number;
  pieces: ReadonlyArray<BoardPreviewPiece>;
}) {
  return (
    <div aria-hidden="true" className="absolute inset-0 p-2">
      <div className="relative size-full animate-fade">
        {pieces.map((piece) => (
          <div key={piece.key} style={boardRect(columns, rows, piece)} className="absolute p-0.5">
            <div className="flex size-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-sm border border-line-strong bg-surface px-1 text-ink-soft client:rounded-none [&_svg]:size-4">
              {piece.icon}
              <span className="max-w-full truncate font-bold text-ink text-sm leading-snug">
                {piece.name}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 配置の案 1 つ（選ぶ所に並べる物）。 */
export type BoardChoice = {
  id: string;
  /** 読み上げる名前（「案 1」）。 */
  label: string;
  /** 読み上げだけに出す、物の名前と場所。 */
  description: string;
  pieces: ReadonlyArray<BoardPreviewPiece>;
};

/**
 * 配置の案を、盤の見本（`BoardPreview`）にして並べ、1 つを選ぶ（LLM が作った、ホームの配置の案）。
 * 升は、盤と同じ比（3:2）。スマホは 1 列、`md` から 2 列、`lg` から 3 列（見本の中の名前が読める幅を保つ）。
 * 升どうしは、細い線で区切る（升の周りの 1 本の線。候補の数が列に足りない時も、空の升は置かない）。
 * 選んである升・中のラジオボタンは、絵の候補（`PictureChoices`）と同じ形（`ChoiceCell`）。
 * `waiting`（「配置の案を作っています」）がある間は、案の代わりに、1 段の空の升と、まん中に、その 1 言
 * （`waitingNote` は、その下の小さな 1 行。どれくらい待つか）。
 */
export function BoardChoices({
  label,
  columns,
  rows,
  choices,
  value,
  onChange,
  waiting,
  waitingNote,
}: {
  /** 並びの名前（読み上げる）。 */
  label: string;
  columns: number;
  rows: number;
  choices: ReadonlyArray<BoardChoice>;
  value: string | undefined;
  onChange: (id: string) => void;
  waiting?: ReactNode;
  waitingNote?: ReactNode;
}) {
  const name = useId();
  const shown = waiting ? [] : choices;
  return (
    <div className="relative">
      <div
        role="radiogroup"
        aria-label={label}
        aria-busy={waiting ? true : undefined}
        className="grid grid-cols-1 gap-px p-px md:grid-cols-2 lg:grid-cols-3"
      >
        {shown.map((choice) => (
          <ChoiceCell
            key={choice.id}
            name={name}
            label={choice.label}
            description={choice.description}
            selected={choice.id === value}
            onSelect={() => onChange(choice.id)}
            className="aspect-[3/2] ring-1 ring-line"
          >
            <BoardPreview columns={columns} rows={rows} pieces={choice.pieces} />
          </ChoiceCell>
        ))}
        {/* 待っている間は、1 段ぶんの空の升（スマホは 1 つ、md は 2 つ、lg は 3 つ） */}
        {waiting &&
          ["", "hidden md:block", "hidden lg:block"].map((shownFrom) => (
            <span
              key={shownFrom}
              aria-hidden="true"
              className={cx("aspect-[3/2] bg-well ring-1 ring-line", shownFrom)}
            />
          ))}
      </div>
      {waiting && <ChoiceWaiting note={waitingNote}>{waiting}</ChoiceWaiting>}
    </div>
  );
}
