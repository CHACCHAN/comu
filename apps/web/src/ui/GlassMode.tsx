import { useState } from "react";
import { Segmented } from "./Segmented";

/**
 * ガラスの見た目（Liquid Glass）を、描くか・描かないか（利用者が頼んだ。2026-12-14。「キオスク端末側の負荷が高くて
 * 動作が重たいので、Liquid Glass あり、なしを切り替えできるようにしてほしい」）。
 *   あり（初めの値）… ライブラリが、WebGL2 でガラスを描く（後ろを曲げて映す・レンズが滑る）
 *   なし           … ガラスを描かない。ライブラリは、WebGL2 の無い端末と同じ、CSS だけの形になる（役割・名前・言葉は同じ）。
 *                     後ろのぼかし（backdrop-filter）も切り、浮いている物（ダイアログ・知らせ・行き先の帯）は、
 *                     透けない面にする（`src/glass.css` の `html[data-glass="off"]`。iOS の「透明度を下げる」と同じ考え）
 * 選んだ物は、ブラウザ（タブレットのアプリでは端末）ごとに覚える。壁のタブレットだけ「なし」にして、スマホは「あり」のまま、にできる。
 *
 * 切り方: ライブラリ（`src/liquid-glass/`。手で直さない）は、ガラスを描く仕組み（エンジン）を、初めて要る時に 1 度だけ作り、
 * `canvas.getContext("webgl2")` が null なら、CSS だけの形に倒れる。切る口は無いので、「なし」の時は、最初の描画の前に、
 * その頼みにだけ null を返す（`<canvas>` の 2D の絵＝部屋の画像を縮める・色を読む、には触らない。comu は、ほかに WebGL を使わない）。
 * エンジンは作り直せないので、選び直した時は、画面を読み込み直す。
 */
export type GlassMode = "on" | "off";

/** ブラウザごとに覚えておく所。 */
const KEY = "comu.glass";

const OPTIONS: Array<{ value: GlassMode; label: string }> = [
  { value: "on", label: "あり" },
  { value: "off", label: "なし" },
];

/** ガラスを描く頼み（この 3 つ）にだけ、null を返す。 */
const GLASS_CONTEXTS: ReadonlySet<string> = new Set(["webgl2", "webgl", "experimental-webgl"]);

function stored(): GlassMode {
  try {
    return localStorage.getItem(KEY) === "off" ? "off" : "on";
  } catch {
    // 保存できない設定のブラウザでは、覚えないだけ（ガラスは、描く）
    return "on";
  }
}

/**
 * 覚えてある選び方を、画面に当てる。最初の描画の前に 1 度呼ぶ（main.tsx。ライブラリがエンジンを作る前でないと、効かない）。
 * 「なし」の時は、`html[data-glass="off"]` を付け（見た目は `src/glass.css`）、ガラスを描く頼みを断る。
 */
export function applyStoredGlass(): void {
  if (stored() !== "off") return;
  document.documentElement.dataset.glass = "off";
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(
    this: HTMLCanvasElement,
    kind: string,
    ...rest: unknown[]
  ) {
    if (GLASS_CONTEXTS.has(kind)) return null;
    return (real as (kind: string, ...rest: unknown[]) => unknown).call(this, kind, ...rest);
  } as typeof real;
}

/**
 * ガラスの見た目の切り替え（あり・なし）。左に名前、右に、選ぶ所。「この画面」の設定（`ScreenSettings`）に置く。
 * 選び直すと、覚えてから、画面を読み込み直す（上の訳）。覚えられないブラウザでは、何も変えない（読み込み直すと、元に戻るだけなので）。
 */
export function GlassSwitch({ className }: { className?: string }) {
  const [mode, setMode] = useState<GlassMode>(stored);

  const choose = (next: GlassMode) => {
    if (next === mode) return;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      return;
    }
    setMode(next);
    window.location.reload();
  };

  return (
    <Segmented
      label="ガラスの見た目"
      options={OPTIONS}
      value={mode}
      onChange={choose}
      className={className}
    />
  );
}
