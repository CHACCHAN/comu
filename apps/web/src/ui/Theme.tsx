import { useEffect, useState } from "react";
import { Segmented } from "./Segmented";

/**
 * 画面の色。2 つを、別々に選ぶ（利用者が決めた）:
 *   明るさ（`ThemeSwitch`）… 「自動」は端末の明暗の設定に従い、「明」「暗」は、それに決める
 *   色合い（`PaletteSwitch`）… 茶（初めの物）・紺・紫・灰。どの色合いにも、明と暗がある
 * 色そのものは index.css（茶。`html[data-theme="dark"]` の時に、暗い色に入れ替わる）と、
 * palettes.css（茶のほかの色合い。`html[data-palette]`。scripts/palettes.ts が作る）。
 * 選んだ物はブラウザ（タブレットのアプリでは端末）ごとに覚える。最初の描画の前に、index.html の頭でも当てている。
 */
export type ThemeChoice = "auto" | "light" | "dark";

/** 色合い。茶（`cocoa`）が初めの物で、`html[data-palette]` を付けない。 */
export type Palette = "cocoa" | "navy" | "plum" | "gray";

/** ブラウザごとに覚えておく所（index.html の頭の小さな script と同じ名前）。 */
const KEY = "comu.theme";
const PALETTE_KEY = "comu.palette";

const OPTIONS: Array<{ value: ThemeChoice; label: string }> = [
  { value: "auto", label: "自動" },
  { value: "light", label: "明" },
  { value: "dark", label: "暗" },
];

/** 色だけで伝えない: 見本の丸に、色の名前を添える。 */
const PALETTES: Array<{ value: Palette; label: string }> = [
  { value: "cocoa", label: "茶" },
  { value: "navy", label: "紺" },
  { value: "plum", label: "紫" },
  { value: "gray", label: "灰" },
];

const DARK_QUERY = "(prefers-color-scheme: dark)";

function stored(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "auto";
  } catch {
    // 保存できない設定のブラウザでは、覚えないだけ
    return "auto";
  }
}

function storedPalette(): Palette {
  try {
    const value = localStorage.getItem(PALETTE_KEY);
    return PALETTES.find((palette) => palette.value === value)?.value ?? "cocoa";
  } catch {
    return "cocoa";
  }
}

function resolve(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "auto") return choice;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function apply(choice: ThemeChoice, palette: Palette): void {
  const root = document.documentElement;
  root.dataset.theme = resolve(choice);
  if (palette === "cocoa") delete root.dataset.palette;
  else root.dataset.palette = palette;
  // 画面の上の帯の色（スマホのブラウザの帯）を、いまの地の色に合わせる
  const ground = getComputedStyle(root).getPropertyValue("--color-ground").trim();
  if (ground === "") return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = ground;
    meta.removeAttribute("media");
  }
}

/**
 * 覚えてある色を、画面に当てる。「自動」の間は、端末の設定が変わるのを追いかける。最初の描画の前に 1 度呼ぶ（main.tsx）。
 */
export function applyStoredTheme(): void {
  apply(stored(), storedPalette());
  window.matchMedia(DARK_QUERY).addEventListener("change", () => {
    if (stored() === "auto") apply("auto", storedPalette());
  });
}

/** ほかの画面（同じブラウザの別のタブ）で選び直した時も、合わせる。 */
function useStored<T>(key: string, read: () => T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(read);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      setValue(read());
      apply(stored(), storedPalette());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, read]);
  return [value, setValue];
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 覚えられなくても、いまの画面には効く
  }
}

/** 画面の色の切り替え（自動・明・暗）。文字サイズの切り替えの横に置く。 */
export function ThemeSwitch({ className }: { className?: string }) {
  const [choice, setChoice] = useStored(KEY, stored);
  const choose = (next: ThemeChoice) => {
    setChoice(next);
    remember(KEY, next);
    apply(next, storedPalette());
  };
  return (
    <Segmented
      label="画面の色"
      options={OPTIONS}
      value={choice}
      onChange={choose}
      className={className}
    />
  );
}

/** 色合いの切り替え（茶・紺・紫・灰）。画面の色の切り替えの横に置く。 */
export function PaletteSwitch({ className }: { className?: string }) {
  const [palette, setPalette] = useStored(PALETTE_KEY, storedPalette);
  const choose = (next: Palette) => {
    setPalette(next);
    remember(PALETTE_KEY, next);
    apply(stored(), next);
  };
  return (
    <Segmented
      label="色合い"
      options={PALETTES.map((option) => ({ ...option, mark: <Swatch palette={option.value} /> }))}
      value={palette}
      onChange={choose}
      className={className}
    />
  );
}

/**
 * 色合いの見本の丸。半分が濃い色（骨組み）、半分が薄い色（くぼみ）。
 * いまの色合いが何でも、その色合いの色で出す（色は palettes.css の `--palette-*`）。
 */
function Swatch({ palette }: { palette: Palette }) {
  return (
    <span
      aria-hidden="true"
      className="size-4.5 shrink-0 rounded-full border-[0.1rem] sm:size-5"
      style={{
        backgroundImage: `linear-gradient(135deg, var(--palette-${palette}-deep) 50%, var(--palette-${palette}-pale) 50%)`,
        borderColor: `var(--palette-${palette}-edge)`,
      }}
    />
  );
}
