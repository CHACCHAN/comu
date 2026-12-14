import { useEffect, useId, useState } from "react";
import { PANEL } from "./Card";
import { cx } from "./cx";
import { FORM_LABEL, FORM_NOTE } from "./Field";
import { FieldGroup } from "./FieldGroup";
import { GlassSwitch } from "./GlassMode";
import { PaletteArt } from "./PaletteArt";
import { ChoiceCell } from "./PictureChoices";
import { BASE_PALETTE, PALETTE_LIST, type Palette } from "./palette-list";
import { Segmented } from "./Segmented";
import { TextSizeSwitch } from "./TextSize";

/**
 * 画面の色。2 つを、別々に選ぶ（利用者が決めた）:
 *   明るさ（`ThemeSwitch`）… 「自動」は端末の明暗の設定に従い、「明」「暗」は、それに決める
 *   色合い（`PaletteSwitch`）… 茶（初めの物）・紺・紫・灰と、20 種のグラデーションの色合い（宵の藍…茜）。どの色合いにも、明と暗がある
 * 色そのものは index.css（茶。`html[data-theme="dark"]` の時に、暗い色に入れ替わる）と、
 * palettes.css（茶のほかの色合い。`html[data-palette]`。scripts/palettes.ts が、palette-list.ts から作る）。
 * 選んだ物はブラウザ（タブレットのアプリでは端末）ごとに覚える。最初の描画の前に、index.html の頭でも当てている。
 */
export type ThemeChoice = "auto" | "light" | "dark";

/** ブラウザごとに覚えておく所（index.html の頭の小さな script と同じ名前）。 */
const KEY = "comu.theme";
const PALETTE_KEY = "comu.palette";

const OPTIONS: Array<{ value: ThemeChoice; label: string }> = [
  { value: "auto", label: "自動" },
  { value: "light", label: "明" },
  { value: "dark", label: "暗" },
];

const PALETTE_NAMES: ReadonlySet<string> = new Set(PALETTE_LIST.map((palette) => palette.name));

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
    return value !== null && PALETTE_NAMES.has(value) ? (value as Palette) : BASE_PALETTE;
  } catch {
    return BASE_PALETTE;
  }
}

function resolve(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "auto") return choice;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function apply(choice: ThemeChoice, palette: Palette): void {
  const root = document.documentElement;
  root.dataset.theme = resolve(choice);
  if (palette === BASE_PALETTE) delete root.dataset.palette;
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

/** 画面の色の切り替え（自動・明・暗）。左に名前、右に、選ぶ所。 */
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

/**
 * 色合いを選ぶ所（茶・紺・紫・灰と、20 種のグラデーション）。iOS の「設定」の、見本の並ぶ段のように、名前（「色合い」）を
 * 面の外の左上に置き、丸い面の中に、丸い見本の升（その色合いのグラデーションと質感の絵に、名前を添えた物）を並べる。
 * 選んである升は、濃い縁と、角の丸い ✓ の印と、骨組みの色の名前の段（色だけで伝えない）。
 * 中は、本物のラジオボタン（読み上げの名前は、色合いの名前。矢印キーで動かせる）。
 * 列の数は、置かれた幅で決まる（スマホ 4 列・文字サイズ「大」のスマホ 3 列・縦置きのタブレット 6 列・広い画面 8 列。どれも 24 を割り切る）。
 */
export function PaletteSwitch({ className }: { className?: string }) {
  const [palette, setPalette] = useStored(PALETTE_KEY, storedPalette);
  const labelId = useId();
  const name = useId();
  const choose = (next: Palette) => {
    setPalette(next);
    remember(PALETTE_KEY, next);
    apply(stored(), next);
  };
  return (
    <div className={cx("@container flex w-full min-w-0 basis-full flex-col gap-1.5", className)}>
      <span id={labelId} className={FORM_LABEL}>
        色合い
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className={cx(
          PANEL,
          "grid grid-cols-3 gap-2 p-3 @min-[20rem]:grid-cols-4 @min-[36rem]:grid-cols-6 @min-[36rem]:gap-3 @min-[36rem]:p-4 @min-[52rem]:grid-cols-8",
        )}
      >
        {PALETTE_LIST.map((option) => {
          const selected = option.name === palette;
          return (
            <ChoiceCell
              key={option.name}
              name={name}
              label={option.label}
              selected={selected}
              onSelect={() => choose(option.name)}
            >
              <PaletteArt palette={option.name} className="h-12 md:h-14" />
              {/* 選んである升は、名前の段も、骨組みの色で塗る（「文字サイズ」などの切り替えと同じ。暗い時も、はっきり分かる） */}
              <span
                className={cx(
                  "block truncate px-1 py-2 text-center font-bold font-display text-sm leading-tight md:py-2.5 md:text-lg",
                  selected ? "bg-frame text-on-frame" : "bg-well",
                )}
              >
                {option.label}
              </span>
            </ChoiceCell>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 「この画面」の設定（このブラウザ・この端末だけの事）。iOS の「画面表示と明るさ」の形: 丸い面 1 つに、
 * 「文字サイズ」と「画面の色」の行（左に名前、右に、選ぶ所）。その下に、「ガラスの見た目」（あり・なし。`GlassMode.tsx`）の行と、
 * 色合いの見本の段。
 * キオスクの「その他」と、クライアントの「設定」の両方が、これを置く。
 */
export function ScreenSettings() {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <FieldGroup legend="文字と明るさ">
        <TextSizeSwitch />
        <ThemeSwitch />
      </FieldGroup>
      <FieldGroup
        legend="ガラス"
        after={
          <p className={cx(FORM_NOTE, "px-4 md:px-5")}>
            「なし」にすると、動きが軽くなります。変えると、画面を読み込み直します。
          </p>
        }
      >
        <GlassSwitch />
      </FieldGroup>
      <PaletteSwitch />
    </div>
  );
}
