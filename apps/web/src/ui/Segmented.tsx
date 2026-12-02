import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { SlidingPill } from "./motion";

/**
 * 2〜4 つから 1 つを選ぶ、横並びの切り替え（文字サイズ・画面の色・色合い）。名前を左に、選ぶ所を右に置く。
 * 選んだ方へ、骨組みの色の印が滑って移る。中は、本物のラジオボタン（矢印キーで動かせる）。
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  /** 切り替えの名前（「文字サイズ」）。読み上げの名前にもなる。 */
  label: ReactNode;
  options: ReadonlyArray<{ value: T; label: string; mark?: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const labelId = useId();
  const name = useId();
  return (
    // 名前と並びが、横に入りきらない時（文字サイズ「大」のスマホ）は、名前を上の段に回す
    <div
      className={cx("flex max-w-full shrink-0 flex-wrap items-center gap-2 sm:gap-3", className)}
    >
      <span
        id={labelId}
        className="whitespace-nowrap font-display text-sm font-extrabold text-ink-soft"
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex rounded-full border-[0.09rem] border-line bg-well p-1"
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              className={cx(
                "relative isolate flex min-h-touch min-w-12 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-display font-extrabold leading-none transition-colors duration-200 sm:min-w-16 sm:px-4",
                // 印（見本の丸）が付く分、スマホでは、左右を詰める（4 つが 1 行に入るように）
                option.mark ? "px-2" : "px-3",
                "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2",
                selected ? "text-on-frame" : "text-ink",
              )}
            >
              {/* 本物の入力は、見えないまま、押す所の全部に重ねる */}
              <input
                type="radio"
                name={name}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              {selected && (
                <SlidingPill group={name} className="absolute inset-0 -z-1 rounded-full bg-frame" />
              )}
              {option.mark}
              {option.label}
            </label>
          );
        })}
      </div>
    </div>
  );
}
