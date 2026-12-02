import { useState } from "react";
import { Segmented } from "./Segmented";

/** 文字サイズ。「大」は、画面の全部（字・ボタン・余白）が 1.2 倍になる（index.css の `html[data-text-size]`）。 */
export type TextSize = "standard" | "large";

/** ブラウザごとに覚えておく所。 */
const KEY = "comu.textSize";

const OPTIONS: Array<{ value: TextSize; label: string }> = [
  { value: "standard", label: "標準" },
  { value: "large", label: "大" },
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

/** 文字サイズの切り替え（標準・大）。画面の下の帯と、「その他」に置く。 */
export function TextSizeSwitch({ className }: { className?: string }) {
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
    <Segmented
      label={
        <>
          文字<span className="max-sm:sr-only">サイズ</span>
        </>
      }
      options={OPTIONS}
      value={size}
      onChange={choose}
      className={className}
    />
  );
}
