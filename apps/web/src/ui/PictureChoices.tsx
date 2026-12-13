import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { CheckIcon } from "./icons";
import { Spinner } from "./Spinner";

export type PictureChoice = {
  id: string;
  /** 読み上げる名前（「候補 1」）。 */
  label: string;
  /** `<img>` に渡す URL。 */
  src: string;
};

/**
 * 絵の候補を、丸い升の格子（2 列）に並べて、1 つを選ぶ。
 * 選んである升は、濃い縁と、角の丸い ✓ の印（絵の地は、明るい時も暗い時もクリームなので、縁は、どちらでも濃い帯の色）。
 * 中は、本物のラジオボタン（矢印キーで動かせる）。
 * `waiting`（「絵を作っています」）がある間は、候補の代わりに、空の升と、まん中に、その 1 言。
 * 絵は `<img>` で出す（絵の中の物は、動かない）。升の比は 4:3（部屋の画像と同じ）。
 */
export function PictureChoices({
  label,
  pictures,
  value,
  onChange,
  waiting,
  cells = 4,
}: {
  /** 並びの名前（読み上げる）。 */
  label: string;
  pictures: ReadonlyArray<PictureChoice>;
  value: string | undefined;
  onChange: (id: string) => void;
  waiting?: ReactNode;
  /** 待っている間の、空の升の数。 */
  cells?: number;
}) {
  const name = useId();
  const shown = waiting ? [] : pictures;
  return (
    <div className="relative">
      <div
        role="radiogroup"
        aria-label={label}
        aria-busy={waiting ? true : undefined}
        className="grid grid-cols-2 gap-2 md:gap-3"
      >
        {shown.map((picture) => (
          <ChoiceCell
            key={picture.id}
            name={name}
            label={picture.label}
            selected={picture.id === value}
            onSelect={() => onChange(picture.id)}
            className="aspect-[4/3]"
          >
            <img
              src={picture.src}
              alt=""
              draggable={false}
              className="size-full animate-fade object-cover"
            />
          </ChoiceCell>
        ))}
        {waiting &&
          Array.from({ length: cells }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 空の升は、どれも同じ
            <span key={index} aria-hidden="true" className={cx(BLANK_CELL, "aspect-[4/3]")} />
          ))}
      </div>
      {waiting && <ChoiceWaiting>{waiting}</ChoiceWaiting>}
    </div>
  );
}

/** 待っている間の、空の升。 */
export const BLANK_CELL = "rounded-inset bg-well ring-1 ring-line/50";

/**
 * 選ぶ格子の升 1 つ（絵の候補・配置の案・色合い。`ui/` の中で使う）。丸い升。中は、本物のラジオボタンを、升の全部に、見えないまま重ねる。
 * 選んである升は、濃い縁と、角の丸い ✓ の印。`description` は、読み上げだけに出す、中身の言葉（配置の案の、物の場所）。
 * 大きさ（升の比）は `className` で決める。
 */
export function ChoiceCell({
  name,
  label,
  description,
  selected,
  onSelect,
  className,
  children,
}: {
  /** 同じ並びのラジオボタンに、同じ名前。 */
  name: string;
  label: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
  children: ReactNode;
}) {
  const describedBy = useId();
  return (
    <label
      className={cx(
        "relative isolate block cursor-pointer overflow-hidden rounded-inset bg-well",
        // 選んである升は、升の外に、骨組みの色の輪（絵の色に関わらず、面の地の上で見える）
        selected ? "ring-3 ring-frame" : "ring-1 ring-line",
        "has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2",
        className,
      )}
    >
      <input
        type="radio"
        name={name}
        aria-label={label}
        aria-describedby={description ? describedBy : undefined}
        checked={selected}
        onChange={onSelect}
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
      />
      {children}
      {description && (
        <span id={describedBy} className="sr-only">
          {description}
        </span>
      )}
      {selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-frame text-on-frame md:size-8"
        >
          <CheckIcon className="size-5" />
        </span>
      )}
    </label>
  );
}

/**
 * 選ぶ格子の上に重ねる、待っている間の 1 言（まん中に、回る印と）。
 * `note` は、その下の小さな 1 行（どれくらい待つか）。
 */
export function ChoiceWaiting({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <p
      role="status"
      className="absolute inset-0 flex items-center justify-center gap-3 px-4 text-center font-bold font-display text-base text-ink-soft md:text-lg"
    >
      <Spinner />
      {note ? (
        <span className="flex flex-col text-left">
          <span>{children}</span>
          <span className="font-normal text-sm md:text-base">{note}</span>
        </span>
      ) : (
        children
      )}
    </p>
  );
}
