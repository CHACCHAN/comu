import { useId } from "react";
import { GlassTabs } from "../liquid-glass";
import { cx } from "./cx";
import { ROW_LABEL } from "./Field";

/**
 * 2〜4 つから 1 つを選ぶ、横並びの切り替え（文字サイズ・画面の色・ニュースの分野）。iOS の「設定」の行のように、
 * 名前を左に、選ぶ所（segmented control）を右に置く。入りきらない時は、選ぶ所が、名前の下の段に回る。
 * 選ぶ所は、Liquid Glass UI の `GlassTabs`（`src/liquid-glass/glass-tabs.tsx`）: 選んだ方へ、ガラスのレンズが滑って移る。
 * 選んである所は、骨組みの色。働きは、UI SDK の segmented control（ラジオの組。矢印キーで動かせる。読み上げの名前は `label`）。
 * 大きさは rem（押す所 3rem。壁のタブレットでは 4rem）で、ライブラリの px を上書きする。
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  /** 切り替えの名前（「文字サイズ」）。読み上げの名前にもなる。 */
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const labelId = useId();
  return (
    <div
      className={cx(
        "flex max-w-full flex-wrap items-center justify-between gap-x-4 gap-y-2",
        className,
      )}
    >
      {/* 読み上げの名前は、選ぶ所（radiogroup）が持つ。ここは、目で見る名前 */}
      <span id={labelId} aria-hidden="true" className={cx(ROW_LABEL, "whitespace-nowrap")}>
        {label}
      </span>
      <GlassTabs
        aria-label={label}
        options={options}
        value={value}
        onValueChange={onChange}
        size="lg"
        highlightClassName="bg-frame"
        className={cx(
          "max-w-full bg-ink/8! dark:bg-ink/12!",
          // 大きさは rem で決め直す（ライブラリは px。「文字サイズ」で、一緒に大きくなるように）
          "[&_[role=radio]]:h-12! [&_[role=radio]]:min-w-14! [&_[role=radio]]:px-4! [&_[role=radio]]:text-base! [&_[role=radio]]:font-bold!",
          "kiosk:[&_[role=radio]]:h-16! kiosk:[&_[role=radio]]:min-w-20! kiosk:[&_[role=radio]]:px-6! kiosk:[&_[role=radio]]:text-xl!",
          // 字の色は、役目の色（選んである所は、骨組みの色の上の字）
          "[&_[role=radio]]:text-ink-soft! [&_[role=radio][aria-checked=true]]:text-on-frame!",
          "[&_[role=radio]:focus-visible]:ring-focus!",
        )}
      />
    </div>
  );
}
