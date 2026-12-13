// 色合い（茶のほかの物）の色と、見本の絵（グラデーションと質感）を作る。茶（src/index.css の @theme と、暗い時の塗り替え）を
// 変えた時と、色合いを足す・直す時（src/ui/palette-list.ts）に、手で回す: bun run --filter '@comu/web' palettes
//
// 作り方: 茶の色の 1 つずつを OKLCH に直し、明るさはそのままにして、色相と彩度だけを替える。
// 明るさが同じなので、字の読みやすさ（地との明るさの差）は、茶と同じに保たれる（src/ui/palettes.test.ts が確かめる）。
// 色は 2 つの家族に分ける（`familyOf`）: 骨組みの家族（骨組み・帯・札・字・強い線…）と、地の家族（地・面・くぼみ・
// うすい線・骨組みの上の字…）。1 色の色合い（紺・紫・灰）は、どちらも同じ色相。グラデーションの色合いは、骨組みの家族を
// 5 色のうち暗い側の、色みのある色から、地の家族を明るい側の色から、色相と彩度を取って作る（どの色かは palette-list.ts）。
// 役目の色（黄・灯りの橙・赤・緑）と、夜の画面の色は、どの色合いでも替えない。白・黒・灰（色みの無い色）にも、色みを足さない。
import { readFileSync, writeFileSync } from "node:fs";
import {
  BASE_PALETTE,
  PALETTE_LIST,
  type PaletteDefinition,
  type Tint,
} from "../src/ui/palette-list";

const INDEX = new URL("../src/index.css", import.meta.url).pathname;
const OUT = new URL("../src/palettes.css", import.meta.url).pathname;

export { BASE_PALETTE };

/** 茶のほかの色合い（palettes.css に色を書く物）。 */
export const PALETTES = PALETTE_LIST.filter(
  (palette): palette is Exclude<(typeof PALETTE_LIST)[number], { kind: "base" }> =>
    palette.kind !== "base",
);

/**
 * 替えない色: 役目の色（黄・灯り・赤・緑と、その薄い地）と、夜の画面、Liquid Glass の部品が自分の class で使う色
 * （白・黒。Tailwind の既定の値。灰や青のように、名前に数字が付く色は、下の `declarations` が、もともと拾わない）。
 */
const FIXED =
  /^--color-(sun|on-sun|lamp|on-lamp|danger|on-danger|answer|on-answer|hangup|on-hangup|night|on-night|white|black)/;

/**
 * 地の家族（地の側の色相を取る色）。地・面・くぼみ・うすい区切りの線・骨組みの塗りの上の字（明るい時は地と同じクリーム）・
 * 選んだ所の薄い地（`frame-wash`）・押す所の面。これ以外（骨組み・帯・札・字・強い線・押す所の縁・幕・影）は、骨組みの家族。
 */
const GROUND_FAMILY = new Set([
  "--color-ground",
  "--color-ground-deep",
  "--color-surface",
  "--color-well",
  "--color-line",
  "--color-frame-wash",
  "--color-key",
  "--color-key-low",
  "--color-on-frame",
  "--color-on-band",
  "--color-on-plate",
  "--color-ledge-shade",
]);

export type Family = "frame" | "ground";

export function familyOf(name: string): Family {
  return GROUND_FAMILY.has(name) ? "ground" : "frame";
}

/**
 * グラデーションの色合いで、彩度を、茶の何倍まで上げてよいか。地は、茶のクリームより色づけない（ほのかに）。骨組みは、はっきり。
 * どちらも、字の読みやすさは、明るさ（茶のまま）が守る。
 */
const MAX_CHROMA: Record<Family, number> = { frame: 2, ground: 1 };

/**
 * 赤（削除・失敗の字。`danger`）との離れ具合を、茶の時の、この割合より縮めない。赤い色合い（茜・鳥居・残り火）でも、
 * 骨組み・字・線が、赤と取り違えられないように、赤に近すぎる色は、彩度を下げる（灰に寄せる）。
 */
const KEEP_FROM_RED = 0.85;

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

/** sRGB（0〜255）を OKLCH に。`h` は度。 */
export function toOklch(r: number, g: number, b: number): { L: number; C: number; h: number } {
  const [R, G, B] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(bb, a) * 180) / Math.PI;
  return { L, C: Math.hypot(a, bb), h: h < 0 ? h + 360 : h };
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

type Rgb = [number, number, number];

const rgbOf = (hex: string): Rgb => {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** OKLab での、2 つの色の離れ具合（0 が同じ。白と黒で 1）。 */
export function distance(x: Rgb, y: Rgb): number {
  const lab = (rgb: Rgb) => {
    const { L, C, h } = toOklch(...rgb);
    return [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)] as const;
  };
  const [a, b] = [lab(x), lab(y)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * 1 つの色を、その色相へ移す（明るさは同じ）。sRGB に入るまで、また `keep`（赤から離れているか）を満たすまで、彩度を下げる。
 */
function shift(color: Rgb, tint: Tint, keep: (rgb: Rgb) => boolean): Rgb {
  const { L, C } = toOklch(...color);
  // 白・黒・灰（色みの無い色）には、色みを足さない
  let chroma = C > 0.004 ? Math.max(C * tint.chroma, tint.minChroma) : 0;
  for (;;) {
    const linear = toLinearRgb(L, chroma, tint.hue);
    if (chroma < 0.001 || linear.every((v) => v >= -0.0005 && v <= 1.0005)) {
      const rgb = linear.map((v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255)) as Rgb;
      if (chroma < 0.001 || keep(rgb)) return rgb;
    }
    chroma *= 0.97;
  }
}

/** CSS の色（`#rrggbb` か `rgb(r g b / a)`）を読む。 */
function parse(value: string): { rgb: Rgb; alpha?: string } {
  if (/^#[0-9a-f]{6}$/i.test(value)) return { rgb: rgbOf(value) };
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/.exec(value);
  if (rgb) return { rgb: [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])], alpha: rgb[4] };
  throw new Error(`読めない色: ${value}`);
}

/** 茶の色を、その色相へ移す。赤（`danger`）との離れ具合は、茶の時の `KEEP_FROM_RED` より縮めない。 */
function convert(value: string, tint: Tint, danger: string): string {
  const { rgb, alpha } = parse(value);
  const red = parse(danger).rgb;
  const far = distance(rgb, red) * KEEP_FROM_RED;
  const [r, g, b] = shift(rgb, tint, (next) => distance(next, red) >= far);
  if (alpha !== undefined) return `rgb(${r} ${g} ${b} / ${alpha})`;
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

type Base = { light: Colors; dark: Colors };
type Made = Exclude<PaletteDefinition, { kind: "base" }>;

const chromaOf = (colors: Colors, name: string) => {
  const value = colors.get(name);
  if (value === undefined) throw new Error(`${name} が無い`);
  return toOklch(...rgbOf(value)).C;
};

/**
 * 色合いの、家族ごとの色相と彩度。グラデーションは、選んだ色の色相を取り、彩度は、茶の同じ所（骨組みは `frame`、
 * 地は `well`）との比（上限は `MAX_CHROMA`）。選んだ色がほとんど灰なら、彩度も、ほとんど無い。
 */
export function tintsOf(base: Base, palette: Made): Record<Family, Tint> {
  if (palette.kind === "solid") return { frame: palette.tint, ground: palette.tint };
  const tint = (family: Family): Tint => {
    const source = palette.stops[family === "frame" ? palette.frame : palette.ground];
    if (source === undefined) throw new Error(`${palette.name}: ${family} の色が無い`);
    const { C, h } = toOklch(...rgbOf(source));
    const reference = chromaOf(base.light, family === "frame" ? "--color-frame" : "--color-well");
    return {
      hue: Math.round(h),
      chroma: Math.round(Math.min(C / reference, MAX_CHROMA[family]) * 100) / 100,
      minChroma: C > 0.02 ? 0.012 : 0,
    };
  };
  return { frame: tint("frame"), ground: tint("ground") };
}

/**
 * 1 つの色合いの、明るい時と暗い時の色。`all` は、その時の全部の色（替えない色も入る。確かめるのに使う）、
 * `changed` は、茶から替える色だけ（CSS に書く分）。
 */
export function paletteColors(
  base: Base,
  palette: Made,
): Record<"light" | "dark", { all: Colors; changed: Colors }> {
  const tints = tintsOf(base, palette);
  const build = (mode: "light" | "dark") => {
    const source = mode === "light" ? base.light : base.dark;
    // 暗い時の、押す所の輪（focus）は、黄のまま
    const fixed = (name: string) =>
      FIXED.test(name) || (mode === "dark" && name === "--color-focus");
    const all: Colors = new Map(mode === "light" ? base.light : [...base.light, ...base.dark]);
    const danger = all.get("--color-danger");
    if (danger === undefined) throw new Error("--color-danger が無い");
    const changed: Colors = new Map();
    for (const [name, value] of source) {
      if (fixed(name)) continue;
      const next = convert(value, tints[familyOf(name)], danger);
      all.set(name, next);
      changed.set(name, next);
    }
    return { all, changed };
  };
  return { light: build("light"), dark: build("dark") };
}

/**
 * 見本と飾りの絵の 5 色（上から下へ）。グラデーションの色合いは、元の 5 色。1 色の色合い（と茶）は、その色合いの、
 * 明るい時の色から作る（濃い台 → 骨組み → うすい字 → 強い線 → くぼみ）。
 */
export function artStops(palette: PaletteDefinition, light: Colors): string[] {
  if (palette.kind === "gradient") return palette.stops.map((stop) => stop.toLowerCase());
  return ["frame-deep", "frame", "ink-soft", "line-strong", "well"].map((name) => {
    const value = light.get(`--color-${name}`);
    if (value === undefined) throw new Error(`--color-${name} が無い`);
    return value;
  });
}

/** 上から下へ、5 色を等しい間（0%・25%・50%・75%・100%）で並べる（向きと間は、書かなければ、そうなる）。 */
const gradientCss = (stops: string[]) => `linear-gradient(${stops.join(", ")})`;

/** src/palettes.css の中身。 */
export function buildCss(indexCss: string): string {
  const base = readBase(indexCss);
  const made = PALETTES.map((palette) => ({ palette, colors: paletteColors(base, palette) }));
  const art = (palette: PaletteDefinition, light: Colors) =>
    `  --palette-${palette.name}-gradient: ${gradientCss(artStops(palette, light))};\n` +
    `  --palette-${palette.name}-texture: var(--texture-${palette.texture});\n` +
    `  --palette-${palette.name}-texture-size: var(--texture-${palette.texture}-size);\n`;
  const current = (name: string) =>
    `  --palette-gradient: var(--palette-${name}-gradient);\n` +
    `  --palette-texture: var(--palette-${name}-texture);\n` +
    `  --palette-texture-size: var(--palette-${name}-texture-size);\n`;
  const cocoa = PALETTE_LIST.find((palette) => palette.name === BASE_PALETTE);
  if (cocoa === undefined) throw new Error("茶が無い");

  let css = `/*
 * 色合い（茶のほかの物）。scripts/palettes.ts が、src/ui/palette-list.ts から作る。手で直さない（直す時は、一覧か道具を
 * 直して作り直す: bun run --filter '@comu/web' palettes）。茶（index.css）を変えた時も、作り直す。
 * 選ぶのは「その他」・「この画面」の「色合い」（src/ui/Theme.tsx が \`html[data-palette]\` に入れる。茶の時は、付けない）。
 * 黄・灯りの橙・赤・緑（役目の色）は、どの色合いでも同じ。
 */

/*
 * 見本と飾りの絵（グラデーションと質感。src/ui/PaletteArt.tsx）。\`--palette-<名前>-*\` は、いまの色合いが何でも、
 * その色合いの物。\`--palette-gradient\`・\`--palette-texture\`・\`--palette-texture-size\` は、いまの色合いの物。
 * 質感（\`--texture-*\`）は index.css にある。絵は、明るい時も暗い時も同じ（写真と同じ）
 */
:root {
${art(cocoa, base.light)}`;
  for (const { palette, colors } of made) css += art(palette, colors.light.all);
  css += current(BASE_PALETTE);
  css += "}\n";
  for (const { palette, colors } of made) {
    css += `\n:root[data-palette="${palette.name}"] {\n${current(palette.name)}}\n`;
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
  // 確かめやすいように、グラデーションの色合いの、家族ごとの色相と彩度を出す
  const base = readBase(readFileSync(INDEX, "utf8"));
  for (const palette of PALETTES) {
    const { frame, ground } = tintsOf(base, palette);
    console.log(
      `${palette.name.padEnd(15)} 骨組み h${frame.hue} ×${frame.chroma}  地 h${ground.hue} ×${ground.chroma}`,
    );
  }
}
