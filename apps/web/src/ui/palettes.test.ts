import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildCss, PALETTES, paletteColors, readBase } from "../../scripts/palettes";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const indexCss = read("../index.css");

test("palettes.css は、いまの茶（index.css）から作った物と同じ（茶を変えたら、作り直す）", () => {
  // 違っていたら: bun run --filter '@comu/web' palettes
  expect(read("../palettes.css")).toBe(buildCss(indexCss));
});

/** 明るさ（WCAG の相対輝度）。 */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** 字と地の組（[字, 地]）。役目の色（黄・灯り・赤・緑）が、替えた地の上に乗る組も入れる。 */
const PAIRS: Array<[string, string]> = [
  ["ink", "ground"],
  ["ink", "surface"],
  ["ink", "well"],
  ["ink-soft", "ground"],
  ["ink-soft", "surface"],
  ["ink-soft", "well"],
  ["on-frame", "frame"],
  ["on-band", "band"],
  ["on-plate", "plate"],
  ["on-rail", "rail"],
  ["on-rail", "rail-item"],
  ["on-rail-soft", "rail"],
  ["frame-ink", "frame-wash"],
  ["frame-ink", "ground"],
  ["line-strong", "surface"],
  ["line-strong", "ground"],
  ["frame", "ground"],
  ["rail-off", "rail"],
  ["danger", "surface"],
  ["danger", "ground"],
  ["answer", "ground"],
  ["lamp", "rail"],
  ["sun", "rail"],
  ["focus", "ground"],
];

test("どの色合いでも、字と地の明るさの差は、茶と同じに保たれる（明るい時も、暗い時も）", () => {
  const base = readBase(indexCss);
  const cocoa = { light: base.light, dark: new Map([...base.light, ...base.dark]) };
  const worse: string[] = [];
  for (const palette of PALETTES) {
    const colors = paletteColors(base, palette);
    for (const mode of ["light", "dark"] as const) {
      for (const [text, ground] of PAIRS) {
        const of = (all: Map<string, string>) =>
          contrast(all.get(`--color-${text}`) as string, all.get(`--color-${ground}`) as string);
        const before = of(cocoa[mode]);
        const after = of(colors[mode].all);
        // 色相を回すと、明るさが少しだけ動く。茶の 9 割を下回ったら、読みにくくなったと見る
        if (after < before * 0.9) {
          worse.push(
            `${palette.name} ${mode}: ${text} / ${ground} = ${after.toFixed(2)}（茶は ${before.toFixed(2)}）`,
          );
        }
      }
    }
  }
  expect(worse).toEqual([]);
});

test("役目の色（黄・灯り・赤・緑）は、どの色合いでも替えない", () => {
  const css = read("../palettes.css");
  expect(css).not.toMatch(/--color-(sun|lamp|danger|answer|hangup|on-sun|on-lamp)/);
});
