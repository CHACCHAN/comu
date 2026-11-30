import { useEffect, useId, useState } from "react";
import { cx } from "./cx";
import { SlidingPill } from "./motion";

/**
 * 画面の色。「自動」は端末の明暗の設定に従い、「明」「暗」は、それに決める（利用者が決めた）。
 * 色そのものは index.css（`html[data-theme="dark"]` の時に、暗い色に入れ替わる）。
 * 選んだ物はブラウザ（タブレットのアプリでは端末）ごとに覚える。最初の描画の前に、index.html の頭でも当てている。
 */
export type ThemeChoice = "auto" | "light" | "dark";

/** ブラウザごとに覚えておく所（index.html の頭の小さな script と同じ名前）。 */
const KEY = "comu.theme";

const OPTIONS: Array<{ choice: ThemeChoice; label: string }> = [
  { choice: "auto", label: "自動" },
  { choice: "light", label: "明" },
  { choice: "dark", label: "暗" },
];

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** 画面の上の帯の色（スマホのブラウザの帯）。index.css の地の色と合わせる。 */
const THEME_COLOR = { light: "#fff8ec", dark: "#1e1914" } as const;

function stored(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "auto";
  } catch {
    // 保存できない設定のブラウザでは、覚えないだけ
    return "auto";
  }
}

function resolve(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "auto") return choice;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function apply(choice: ThemeChoice): void {
  const theme = resolve(choice);
  document.documentElement.dataset.theme = theme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = THEME_COLOR[theme];
    meta.removeAttribute("media");
  }
}

/**
 * 覚えてある色を、画面に当てる。「自動」の間は、端末の設定が変わるのを追いかける。最初の描画の前に 1 度呼ぶ（main.tsx）。
 */
export function applyStoredTheme(): void {
  apply(stored());
  window.matchMedia(DARK_QUERY).addEventListener("change", () => {
    if (stored() === "auto") apply("auto");
  });
}

/** 画面の色の切り替え（自動・明・暗）。文字サイズの切り替えの横に置く。選んだ方へ、印が滑って移る。 */
export function ThemeSwitch({ className }: { className?: string }) {
  const labelId = useId();
  const name = useId();
  const [choice, setChoice] = useState<ThemeChoice>(stored);

  // ほかの画面（同じブラウザの別のタブ）で選び直した時も、合わせる
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== KEY) return;
      const next = stored();
      setChoice(next);
      apply(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const choose = (next: ThemeChoice) => {
    setChoice(next);
    apply(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // 覚えられなくても、いまの画面には効く
    }
  };

  return (
    <div className={cx("flex shrink-0 items-center gap-2 sm:gap-3", className)}>
      <span
        id={labelId}
        className="whitespace-nowrap font-display text-sm font-extrabold text-ink-soft"
      >
        画面の色
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex rounded-full border-[0.09rem] border-line bg-well p-1"
      >
        {OPTIONS.map((option) => {
          const selected = option.choice === choice;
          return (
            <label
              key={option.choice}
              className={cx(
                "relative isolate flex min-h-touch min-w-12 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 font-display font-extrabold leading-none transition-colors duration-200 sm:min-w-16 sm:px-4",
                "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2",
                selected ? "text-on-frame" : "text-ink",
              )}
            >
              {/* 本物の入力は、見えないまま、押す所の全部に重ねる */}
              <input
                type="radio"
                name={name}
                checked={selected}
                onChange={() => choose(option.choice)}
                className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              {selected && (
                <SlidingPill group={name} className="absolute inset-0 -z-1 rounded-full bg-frame" />
              )}
              {option.label}
            </label>
          );
        })}
      </div>
    </div>
  );
}
