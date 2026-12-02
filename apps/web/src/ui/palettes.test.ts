import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  buildCss,
  familyOf,
  distance as oklabDistance,
  PALETTES,
  paletteColors,
  readBase,
} from "../../scripts/palettes";
import { PALETTE_LIST } from "./palette-list";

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
  ["frame-ink", "frame-wash"],
  ["frame-ink", "ground"],
  ["line-strong", "surface"],
  ["line-strong", "ground"],
  ["frame", "ground"],
  ["danger", "surface"],
  ["danger", "ground"],
  ["answer", "ground"],
  ["lamp", "ground"],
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

const rgb = (value: string): [number, number, number] => {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = Number.parseInt(hex[1] as string, 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  const match = /^rgb\((\d+) (\d+) (\d+) \//.exec(value);
  if (!match) throw new Error(`読めない色: ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};
const distance = (a: string, b: string) => oklabDistance(rgb(a), rgb(b));

test("赤い色合い（茜・鳥居・残り火）でも、骨組みの塗りは、赤（削除・切る）と見分けがつく（明るい時も、暗い時も）", () => {
  const base = readBase(indexCss);
  const near: string[] = [];
  for (const palette of PALETTES) {
    const colors = paletteColors(base, palette);
    for (const mode of ["light", "dark"] as const) {
      const all = colors[mode].all;
      for (const frame of ["frame", "band", "plate"]) {
        for (const red of ["danger", "hangup"]) {
          const d = distance(
            all.get(`--color-${frame}`) as string,
            all.get(`--color-${red}`) as string,
          );
          // 茶の骨組みと赤（削除）の間は、明るい時 0.28・暗い時 0.22 ほど。0.15 より近くなったら、見分けにくい
          if (d < 0.15) near.push(`${palette.name} ${mode}: ${frame} / ${red} = ${d.toFixed(2)}`);
        }
      }
    }
  }
  expect(near).toEqual([]);
});

test("どの色合いの、どの色も、赤（削除・失敗の字）に、茶の時より近づきすぎない（赤い色合いの字や線を、赤と取り違えない）", () => {
  const base = readBase(indexCss);
  const cocoa = { light: base.light, dark: new Map([...base.light, ...base.dark]) };
  const near: string[] = [];
  for (const palette of PALETTES) {
    const colors = paletteColors(base, palette);
    for (const mode of ["light", "dark"] as const) {
      const red = cocoa[mode].get("--color-danger") as string;
      for (const [name, value] of colors[mode].changed) {
        const before = distance(cocoa[mode].get(name) as string, red);
        const after = distance(value, red);
        // 道具は 0.85 倍で止める。丸め（0〜255）の分だけ、少し緩める
        if (after < before * 0.84) {
          near.push(
            `${palette.name} ${mode}: ${name} = ${after.toFixed(3)}（茶は ${before.toFixed(3)}）`,
          );
        }
      }
    }
  }
  expect(near).toEqual([]);
});

test("色の家族: 骨組み・帯・札・字・強い線は骨組みの家族、地・面・くぼみ・骨組みの上の字は地の家族", () => {
  for (const name of ["frame", "band", "plate", "ink", "ink-soft", "line-strong"]) {
    expect(familyOf(`--color-${name}`)).toBe("frame");
  }
  for (const name of ["ground", "surface", "well", "frame-wash", "on-frame", "line"]) {
    expect(familyOf(`--color-${name}`)).toBe("ground");
  }
});

test("色合いの一覧は 24 で、index.html の頭（最初に描く前に当てる所）の一覧と同じ", () => {
  expect(PALETTE_LIST).toHaveLength(24);
  const html = read("../../index.html");
  const list = /var palettes = \[([^\]]*)\]/.exec(html)?.[1];
  expect(list).toBeDefined();
  const early = [...(list as string).matchAll(/"([a-z-]+)"/g)].map((match) => match[1]);
  expect(early).toEqual(PALETTE_LIST.filter((p) => p.kind !== "base").map((p) => p.name));
  // 画面の名前は、重ならない（読み上げで、見分けられる）
  expect(new Set(PALETTE_LIST.map((p) => p.label)).size).toBe(PALETTE_LIST.length);
});

test("どの色合いの質感も、index.css にある（模様と、その大きさ）", () => {
  for (const palette of PALETTE_LIST) {
    expect(indexCss).toContain(`--texture-${palette.texture}:`);
    expect(indexCss).toContain(`--texture-${palette.texture}-size:`);
  }
});
