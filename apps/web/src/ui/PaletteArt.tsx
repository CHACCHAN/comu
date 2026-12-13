import { type CSSProperties, type ReactNode, useId } from "react";
import { GlassCard } from "../liquid-glass";
import { cx } from "./cx";
import type { Palette } from "./palette-list";

/**
 * 色合いの絵: その色合いのグラデーション（5 色。上から下へ）に、質感（粒・線・点…）を重ねた、ざらっとした絵（飾り。読み上げない）。
 * 色と質感は palettes.css の `--palette-*` と、index.css の `--texture-*`・`.palette-art`。
 * `palette` を言わない時は、いまの色合いの絵（選び直すと、すぐ替わる）。言った時は、いまの色合いが何でも、その色合いの絵（見本）。
 * 大きさは、置く側が決める。動かさない。字の後ろには敷かない（字は `ArtCell` のように、平らな札の上に）。
 */
export function PaletteArt({ palette, className }: { palette?: Palette; className?: string }) {
  const style =
    palette === undefined
      ? undefined
      : ({
          "--palette-gradient": `var(--palette-${palette}-gradient)`,
          "--palette-texture": `var(--palette-${palette}-texture)`,
          "--palette-texture-size": `var(--palette-${palette}-texture-size)`,
        } as CSSProperties);
  return <span aria-hidden="true" className={cx("palette-art block", className)} style={style} />;
}

/**
 * 飾りの面（キオスクのホームの、写真がまだ無い時の写真の面）。いまの色合いの絵を、丸い面いっぱいに敷き、上に、ガラスの札を載せる
 * （Liquid Glass の `GlassCard`。色の上に浮かぶ小さな面なので、ガラス。後ろの絵を、曇らせて映す）。
 * 札には、見出し（`PageCell` と同じ大きさ。右に `aside`）と、静かな 1 行（`PageNote`）を置く（字は、絵の上に直に置かない）。
 * 面の余白は `PageCell` と同じ（ホームの盤の、詰めた升では、詰めた余白）。入りきらない分は、面の中で切る。
 */
export function ArtCell({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="relative isolate flex min-h-0 flex-col overflow-hidden rounded-card px-4 py-5 ring-1 ring-line/70 md:px-6 md:py-6"
    >
      <PaletteArt className="absolute inset-0 -z-1" />
      <GlassCard className="flex min-w-0 flex-col gap-1 rounded-inset px-4 py-3 md:px-5 md:py-4">
        <div className="flex items-center justify-between gap-3">
          <h2
            id={headingId}
            className="min-w-0 font-display text-xl font-bold leading-snug md:text-2xl"
          >
            {title}
          </h2>
          {aside}
        </div>
        {children}
      </GlassCard>
    </section>
  );
}
