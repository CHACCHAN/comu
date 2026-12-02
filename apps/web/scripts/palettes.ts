// 色合い（茶のほかの物）の色を作る。茶（src/index.css の @theme と、暗い時の塗り替え）を変えた時と、
// 色合いを足す・直す時に、手で回す: bun run --filter '@comu/web' palettes
//
// 作り方: 茶の色の 1 つずつを OKLCH に直し、明るさはそのままにして、色相と彩度だけを替える。
// 明るさが同じなので、字の読みやすさ（地との明るさの差）は、茶と同じに保たれる（src/ui/palettes.test.ts が確かめる）。
// 役目の色（黄・灯りの橙・赤・緑）と、夜の画面の色は、どの色合いでも替えない。
import { readFileSync, writeFileSync } from "node:fs";

const INDEX = new URL("../src/index.css", import.meta.url).pathname;
const OUT = new URL("../src/palettes.css", import.meta.url).pathname;

/** 色合い。`hue` は OKLCH の色相、`chroma` は茶の彩度に掛ける数、`minChroma` は、色みのある色に残す最小の彩度。 */
export type Palette = { name: string; hue: number; chroma: number; minChroma: number };

/** 茶（何も足さない時の色）の名前。 */
export const BASE_PALETTE = "cocoa";

export const PALETTES: Palette[] = [
  { name: "navy", hue: 258, chroma: 1.5, minChroma: 0.012 },
  { name: "plum", hue: 320, chroma: 1.3, minChroma: 0.012 },
  { name: "gray", hue: 250, chroma: 0.12, minChroma: 0 },
];

/** 替えない色: 役目の色（黄・灯り・赤・緑と、その薄い地）と、夜の画面。 */
const FIXED =
  /^--color-(sun|on-sun|lamp|on-lamp|danger|on-danger|answer|on-answer|hangup|on-hangup|night|on-night)/;

type Colors = Map<string, string>;

function declarations(block: string): Colors {
  const colors: Colors = new Map();
  for (const match of block.matchAll(/^\s*(--color-[a-z-]+):\s*([^;]+);/gm)) {
    colors.set(match[1] as string, (match[2] as string).trim());
  }
  return colors;
}

/** index.css から、茶の色（明るい時・暗い時に塗り替える分）を読む。 */
export function readBase(css: string): { light: Colors; dark: Colors } {
  const darkAt = css.indexOf(':root[data-theme="dark"] {');
  const themeAt = css.indexOf("@theme {");
  if (themeAt < 0 || darkAt < 0) throw new Error("index.css に、色の決まりが見つからない");
  const dark = css.slice(darkAt, css.indexOf("\n}", darkAt));
  return { light: declarations(css.slice(themeAt, darkAt)), dark: declarations(dark) };
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklch(r: number, g: number, b: number): { L: number; C: number } {
  const [R, G, B] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, bb) };
}

function toLinearRgb(L: number, C: number, hue: number): [number, number, number] {
  const a = C * Math.cos((hue * Math.PI) / 180);
  const b = C * Math.sin((hue * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** 1 つの色を、その色合いへ移す（明るさは同じ）。sRGB に入るまで、彩度を下げる。 */
function shift(r: number, g: number, b: number, palette: Palette): [number, number, number] {
  const { L, C } = toOklch(r, g, b);
  // 白・黒・灰（色みの無い色）には、色みを足さない
  let chroma = C > 0.004 ? Math.max(C * palette.chroma, palette.minChroma) : 0;
  for (;;) {
    const rgb = toLinearRgb(L, chroma, palette.hue);
    if (chroma < 0.001 || rgb.every((v) => v >= -0.0005 && v <= 1.0005)) {
      const [R, G, B] = rgb.map((v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255));
      return [R as number, G as number, B as number];
    }
    chroma *= 0.97;
  }
}

function convert(value: string, palette: Palette): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = Number.parseInt(hex[1] as string, 16);
    const rgb = shift(n >> 16, (n >> 8) & 255, n & 255, palette);
    return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/.exec(value);
  if (rgb) {
    const [r, g, b] = shift(Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), palette);
    return `rgb(${r} ${g} ${b} / ${rgb[4]})`;
  }
  throw new Error(`読めない色: ${value}`);
}

/**
 * 1 つの色合いの、明るい時と暗い時の色。`all` は、その時の全部の色（替えない色も入る。確かめるのに使う）、
 * `changed` は、茶から替える色だけ（CSS に書く分）。
 */
export function paletteColors(
  base: { light: Colors; dark: Colors },
  palette: Palette,
): Record<"light" | "dark", { all: Colors; changed: Colors }> {
  const build = (mode: "light" | "dark") => {
    const source = mode === "light" ? base.light : base.dark;
    // 暗い時の、押す所の輪（focus）は、黄のまま
    const fixed = (name: string) =>
      FIXED.test(name) || (mode === "dark" && name === "--color-focus");
    const all: Colors = new Map(mode === "light" ? base.light : [...base.light, ...base.dark]);
    const changed: Colors = new Map();
    for (const [name, value] of source) {
      if (fixed(name)) continue;
      const next = convert(value, palette);
      all.set(name, next);
      changed.set(name, next);
    }
    return { all, changed };
  };
  return { light: build("light"), dark: build("dark") };
}

/** src/palettes.css の中身。 */
export function buildCss(indexCss: string): string {
  const base = readBase(indexCss);
  const pick = (colors: Colors, name: string) => {
    const value = colors.get(name);
    if (value === undefined) throw new Error(`${name} が無い`);
    return value;
  };
  const swatch = (name: string, colors: Colors) =>
    `  --palette-${name}-deep: ${pick(colors, "--color-frame")};\n` +
    `  --palette-${name}-pale: ${pick(colors, "--color-well")};\n` +
    `  --palette-${name}-edge: ${pick(colors, "--color-line-strong")};\n`;
  let css = `/*
 * 色合い（茶のほかの物）。scripts/palettes.ts が作る。手で直さない（直す時は、道具の数字を変えて作り直す:
 * bun run --filter '@comu/web' palettes）。茶（index.css）を変えた時も、作り直す。
 * 選ぶのは「その他」の「色合い」（src/ui/Theme.tsx が \`html[data-palette]\` に入れる。茶の時は、付けない）。
 * 黄・灯りの橙・赤・緑（役目の色）は、どの色合いでも同じ。
 */

/* 「色合い」の選ぶ所に出す見本（濃い色・薄い色・縁）。いまの色合いが何でも、同じ色で出す */
:root {
${swatch(BASE_PALETTE, base.light)}`;
  const made = PALETTES.map((palette) => ({ palette, colors: paletteColors(base, palette) }));
  for (const { palette, colors } of made) css += swatch(palette.name, colors.light.all);
  css += "}\n";
  for (const { palette, colors } of made) {
    for (const mode of ["light", "dark"] as const) {
      const selector =
        mode === "light"
          ? `:root[data-palette="${palette.name}"]:not([data-theme="dark"])`
          : `:root[data-palette="${palette.name}"][data-theme="dark"]`;
      css += `\n${selector} {\n`;
      for (const [name, value] of colors[mode].changed) css += `  ${name}: ${value};\n`;
      css += "}\n";
    }
  }
  return css;
}

if (import.meta.main) {
  writeFileSync(OUT, buildCss(readFileSync(INDEX, "utf8")));
  console.log(`作った: ${OUT}`);
}
