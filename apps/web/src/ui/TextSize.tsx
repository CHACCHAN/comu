import { useId, useState } from "react";
import { cx } from "./cx";
import { SlidingPill } from "./motion";

/** 文字サイズ。「大」は、画面の全部（字・ボタン・余白）が 1.2 倍になる（index.css の `html[data-text-size]`）。 */
export type TextSize = "standard" | "large";

/** ブラウザごとに覚えておく所。 */
const KEY = "comu.textSize";

const OPTIONS: Array<{ size: TextSize; label: string }> = [
  { size: "standard", label: "標準" },
  { size: "large", label: "大" },
];

function stored(): TextSize {
  try {
    return localStorage.getItem(KEY) === "large" ? "large" : "standard";
  } catch {
    // 保存できない設定のブラウザでは、覚えないだけ
    return "standard";
  }
}

function apply(size: TextSize): void {
  if (size === "large") document.documentElement.dataset.textSize = "large";
  else delete document.documentElement.dataset.textSize;
}

/** 覚えてある文字サイズを、画面に当てる。最初の描画の前に 1 度呼ぶ（main.tsx）。 */
export function applyStoredTextSize(): void {
  apply(stored());
}

/** 文字サイズの切り替え（標準・大）。選んだ方へ、青い印が滑って移る。画面の下の帯に置く。 */
export function TextSizeSwitch({ className }: { className?: string }) {
  const labelId = useId();
  const name = useId();
  const [size, setSize] = useState<TextSize>(stored);

  const choose = (next: TextSize) => {
    setSize(next);
    apply(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // 覚えられなくても、いまの画面には効く
    }
  };

  return (
    <div className={cx("flex shrink-0 items-center gap-2 sm:gap-3", className)}>
      <span
        id={labelId}
        className="whitespace-nowrap font-display text-sm font-extrabold text-ink-soft"
      >
        文字<span className="max-sm:sr-only">サイズ</span>
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex rounded-full border-[0.09rem] border-line bg-well p-1"
      >
        {OPTIONS.map((option) => {
          const selected = option.size === size;
          return (
            <label
              key={option.size}
              className={cx(
                "relative isolate flex min-h-touch min-w-12 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 font-display font-extrabold leading-none transition-colors duration-200 sm:min-w-16 sm:px-4",
                "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2",
                selected ? "text-on-frame" : "text-ink",
              )}
            >
              {/* 本物の入力は、見えないまま、押す所の全部に重ねる */}
              <input
                type="radio"
                name={name}
                checked={selected}
                onChange={() => choose(option.size)}
                className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              {selected && (
                <SlidingPill group={name} className="absolute inset-0 -z-1 rounded-full bg-frame" />
              )}
              {option.label}
            </label>
          );
        })}
      </div>
    </div>
  );
}
