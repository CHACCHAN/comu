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
 * 絵の候補を、細い線で区切った格子（2 列）に並べて、1 つを選ぶ。全体で 1 つの枠（平らで、角は立てる）。
 * 選んである升は、濃い縁と、角のチェックの印（絵の地は、明るい時も暗い時もクリームなので、縁は、どちらでも濃い帯の色）。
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
  // 升は、いつも 2 列を埋める（候補が 3 枚の時は、最後に空の升）
  const blanks = waiting ? cells : shown.length % 2;
  return (
    <div className="relative">
      <div
        role="radiogroup"
        aria-label={label}
        aria-busy={waiting ? true : undefined}
        className="grid grid-cols-2 gap-px border border-line bg-line"
      >
        {shown.map((picture) => {
          const selected = picture.id === value;
          return (
            <label
              key={picture.id}
              className={cx(
                "relative isolate block aspect-[4/3] cursor-pointer bg-well",
                "has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:-outline-offset-3",
              )}
            >
              {/* 本物の入力は、見えないまま、升の全部に重ねる */}
              <input
                type="radio"
                name={name}
                aria-label={picture.label}
                checked={selected}
                onChange={() => onChange(picture.id)}
                className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              <img
                src={picture.src}
                alt=""
                draggable={false}
                className="size-full animate-fade object-cover"
              />
              {selected && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 border-[0.22rem] border-band"
                >
                  <span className="absolute top-0 right-0 flex size-8 items-center justify-center bg-band text-on-band md:size-9">
                    <CheckIcon className="size-5" />
                  </span>
                </span>
              )}
            </label>
          );
        })}
        {Array.from({ length: blanks }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 空の升は、どれも同じ
          <span key={index} aria-hidden="true" className="block aspect-[4/3] bg-well" />
        ))}
      </div>
      {waiting && (
        <p
          role="status"
          className="absolute inset-0 flex items-center justify-center gap-3 px-4 text-center font-bold font-display text-base text-ink-soft md:text-lg"
        >
          <Spinner />
          {waiting}
        </p>
      )}
    </div>
  );
}
