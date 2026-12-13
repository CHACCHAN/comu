import { useEffect, useState } from "react";

/** `@theme` の色の名前（`--color-<名前>`）。 */
export type ThemeColorName =
  | "frame"
  | "on-frame"
  | "sun"
  | "lamp"
  | "answer"
  | "hangup"
  | "danger"
  | "surface"
  | "well"
  | "ground"
  | "ground-deep"
  | "ink"
  | "line"
  | "line-strong";

let probe: CanvasRenderingContext2D | null | undefined;

/** CSS の色の書き方（`oklch(…)` など）を、`#rrggbb` に直す。直せない時は、そのまま返す。 */
function toHex(value: string): string {
  if (probe === undefined) probe = document.createElement("canvas").getContext("2d");
  if (!probe) return value;
  probe.fillStyle = "#000000";
  probe.fillStyle = value;
  return probe.fillStyle;
}

function read(name: ThemeColorName): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`);
  return toHex(value.trim());
}

/**
 * いまの `@theme` の色を、`#rrggbb` で返す。画面の色（明・暗）か色合いが変わると、返す値も変わる。
 *
 * Liquid Glass の部品のうち、canvas で描く物（`Switch`・`Checkbox`・`RangeSlider`）は、色を CSS の変数では受け取れず、
 * `color` に、色そのものを渡す。そこへ、役目の色（点いている＝灯り・選んである＝骨組み）を渡すのに使う。
 * class で色を付けられる物（`Button`・`GlassTabs` の `highlightClassName`）では、使わない。
 */
export function useThemeColor(name: ThemeColorName): string {
  const [color, setColor] = useState(() => read(name));
  useEffect(() => {
    const update = () => setColor(read(name));
    update();
    // 明・暗（data-theme）と色合い（data-palette）は、どちらも html の属性で変わる（ui/Theme.tsx）
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-palette"],
    });
    return () => observer.disconnect();
  }, [name]);
  return color;
}
