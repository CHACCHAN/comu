import type { ReactNode } from "react";
import { GlassCard } from "../liquid-glass";
import { cx } from "./cx";

/**
 * 映像や暗い帯の上に載せる、短い言葉の札（通話の画面の「〇〇 さん」「こちら」「マイク 切」）。
 * 丸薬の形の、色の付いたガラス（Liquid Glass の `GlassCard`。`tinted`）: ふつうは、帯の色のガラスに白い字、
 * `lamp` は、灯りの色のガラス。
 * 透明なガラスにはしない: 透明なガラスは、映像（WebRTC の `<video>`）を映さず、下に隠れているページを
 * 映してしまう（`IconButton.tsx` に訳）。押す物ではない（押す物は `Button`・`IconButton`）。
 */
export function GlassChip({ children, lamp = false }: { children: ReactNode; lamp?: boolean }) {
  return (
    <GlassCard
      material="tinted"
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-sm font-extrabold leading-snug md:text-base",
        lamp ? "bg-lamp text-on-lamp" : "bg-band text-on-band",
      )}
    >
      {children}
    </GlassCard>
  );
}
