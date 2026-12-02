/**
 * 色合いの一覧（「その他」・「この画面」の「色合い」で選ぶ物）。名前・画面の名前・色の元・質感。
 * 選ぶ所（`Theme.tsx`）と、色を作る道具（`scripts/palettes.ts` → `src/palettes.css`）の両方が、これを読む。
 * 足す・直す時は、道具で palettes.css を作り直し（bun run --filter '@comu/web' palettes）、`index.html` の頭の一覧も直す
 * （`palettes.test.ts` が、揃っているかを確かめる）。
 *
 * 2 つの形がある:
 *   1 色（茶・紺・紫・灰）… 骨組みも地も、同じ色相。見本の絵は、その色合いの色から作る
 *   グラデーション（20 種。利用者が選んだ見本「20 textured gradients」の色。2026-12-02）… 5 色（0%・25%・50%・75%・100%）を持ち、
 *     骨組みの色は `frame` 番目の色から、地の色は `ground` 番目の色から、色相と彩度を取る（明るさは、茶のまま）
 */

/**
 * 質感の型（index.css の `--texture-*`）。元の 20 の質感を、8 つにまとめた:
 *   grain（粒・mezzotint・ascii）・hatch（斜めの線）・lines（細い横線・走査線）・flutes（縦の溝）・
 *   dots（点・点字・三角や六角や菱の点）・halftone（網点）・pixels（格子の点・LED・数字）・waves（流れる線・波線・等高線）
 */
export type Texture =
  | "grain"
  | "hatch"
  | "lines"
  | "flutes"
  | "dots"
  | "halftone"
  | "pixels"
  | "waves";

/** 色相と彩度。`hue` は OKLCH の色相、`chroma` は茶の彩度に掛ける数、`minChroma` は、色みのある色に残す最小の彩度。 */
export type Tint = { hue: number; chroma: number; minChroma: number };

type Common = {
  /** `html[data-palette]` と、覚えておく値（`comu.palette`）。グラデーションは、元の名前。 */
  name: string;
  /** 画面の名前（読み上げの名前にもなる）。 */
  label: string;
  texture: Texture;
};

/** 茶（初めの物。index.css の色そのもの）。 */
export type BasePalette = Common & { kind: "base" };
/** 1 色の色合い。 */
export type SolidPalette = Common & { kind: "solid"; tint: Tint };
/** グラデーションの色合い。`frame`・`ground` は、`stops` の何番目の色か。 */
export type GradientPalette = Common & {
  kind: "gradient";
  stops: readonly [string, string, string, string, string];
  frame: number;
  ground: number;
};
export type PaletteDefinition = BasePalette | SolidPalette | GradientPalette;

const gradient = <Name extends string>(
  name: Name,
  label: string,
  stops: GradientPalette["stops"],
  frame: number,
  ground: number,
  texture: Texture,
) => ({ kind: "gradient", name, label, stops, frame, ground, texture }) as const;

/**
 * グラデーションの色合い（元の見本の順）。色は、見本の絵の左の帯から読んだ（±1 の読み違いはあり得る）。名前は元の名前、画面の名前は日本語。
 * 骨組みは、暗い側の、色みのある色から。地は、明るい側の色から（例: 宵の藍＝骨組みは藍、地は、ほのかな桃）。
 * 並び: 名前・画面の名前・5 色（0%・25%・50%・75%・100%）・骨組みの色の番号・地の色の番号・質感。
 */
// biome-ignore format: 1 行に 1 つの色合い（表として読む）
const GRADIENTS = [
  gradient("indigo-hour", "宵の藍", ["#23284F", "#403C6E", "#826897", "#DCA29E", "#F4C99E"], 1, 3, "hatch"),
  gradient("cedar-smoke", "杉の煙", ["#1E1A17", "#3A312A", "#685C50", "#A09486", "#CEC6B9"], 2, 4, "waves"),
  gradient("moon-haze", "おぼろ月", ["#3A404E", "#A19E99", "#E1D8C7", "#747883", "#222836"], 0, 2, "grain"),
  gradient("kyoto-dusk", "京の夕", ["#0B1634", "#1E3C6E", "#8294A8", "#EBAE7F", "#E76C28"], 1, 3, "pixels"),
  gradient("harbor-dawn", "港の朝", ["#0F1A30", "#253952", "#61687B", "#B18886", "#D9AB9E"], 1, 4, "halftone"),
  gradient("moss-light", "苔の光", ["#DFE3D4", "#A7B79C", "#5E765E", "#223225", "#080D09"], 2, 1, "lines"),
  gradient("yuzu-grove", "柚子", ["#F3EFD2", "#E8DEA1", "#CEC76F", "#99A455", "#5C6E3C"], 4, 1, "dots"),
  gradient("aurora-field", "オーロラ", ["#89AEDB", "#9AC79E", "#487F48", "#0F271A", "#060807"], 2, 0, "pixels"),
  gradient("sage-horizon", "草原の空", ["#0E1A32", "#2B4872", "#7CA0C4", "#9DBB87", "#6F9558"], 1, 3, "dots"),
  gradient("kelp-forest", "海の森", ["#08130F", "#15342F", "#52664D", "#A5A46E", "#E3D7A3"], 1, 4, "flutes"),
  gradient("low-tide", "引き潮", ["#C9D5C7", "#87B1AD", "#3D767D", "#173D4A", "#091A24"], 3, 1, "waves"),
  gradient("fuji-morning", "富士の朝", ["#F4EAE1", "#ECC8B8", "#C0B6BE", "#7A89A8", "#3E4F7A"], 4, 1, "waves"),
  gradient("snow-country", "雪国", ["#D6D9DE", "#C6CDD5", "#9BA2AC", "#595F6B", "#252932"], 3, 1, "grain"),
  gradient("lantern-dusk", "提灯", ["#28334F", "#656379", "#C1AC99", "#BEA6A4", "#8F939E"], 0, 2, "dots"),
  gradient("tottori-dunes", "砂丘", ["#1A2B49", "#486285", "#B2B4AF", "#CDA371", "#A8733F"], 1, 3, "grain"),
  gradient("autumn-ridge", "秋の山", ["#24150E", "#5D2E1C", "#A45630", "#D38D5C", "#EAC18D"], 1, 4, "dots"),
  gradient("persimmon-haze", "柿", ["#C3CCD3", "#D3BFB8", "#E0A690", "#E28157", "#D55530"], 4, 0, "pixels"),
  gradient("plum-ember", "残り火", ["#290E15", "#8F302A", "#BC866C", "#8CBBC3", "#D9D3DD"], 0, 3, "pixels"),
  gradient("shrine-gate", "鳥居", ["#10121E", "#2D1827", "#7C2D32", "#C57B72", "#E2D3CE"], 2, 4, "lines"),
  gradient("red-horizon", "茜", ["#0B0B0B", "#7A2721", "#D7585F", "#EEB0BD", "#C2C7CD"], 1, 3, "halftone"),
] as const;

export const PALETTE_LIST = [
  { kind: "base", name: "cocoa", label: "茶", texture: "grain" },
  {
    kind: "solid",
    name: "navy",
    label: "紺",
    texture: "grain",
    tint: { hue: 258, chroma: 1.5, minChroma: 0.012 },
  },
  {
    kind: "solid",
    name: "plum",
    label: "紫",
    texture: "grain",
    tint: { hue: 320, chroma: 1.3, minChroma: 0.012 },
  },
  {
    kind: "solid",
    name: "gray",
    label: "灰",
    texture: "grain",
    tint: { hue: 250, chroma: 0.12, minChroma: 0 },
  },
  ...GRADIENTS,
] as const satisfies readonly PaletteDefinition[];

/** 色合いの名前（`html[data-palette]` の値）。茶（`cocoa`）が初めの物で、`html[data-palette]` を付けない。 */
export type Palette = (typeof PALETTE_LIST)[number]["name"];

/** 茶（何も足さない時の色）の名前。 */
export const BASE_PALETTE = "cocoa" satisfies Palette;
