import { createContext } from "react";

/**
 * 面の class。地（グラデーション）の上に載る、丸い、平らな面（一覧のまとまり・升・知らせ。手本は iOS の「設定」の、
 * 行のまとまり＝inset grouped list）。ガラスにはしない（ガラスは、押す物と、写真・映像の上に浮かぶ小さな面だけ。
 * 面は、字を読む所なので、不透明にする）。影は付けない。縁は、うすい輪（`ring`。枠の幅を取らない）: 明るい時は、
 * 地（クリーム）と面（白）の差が小さいので、ごくうすく。暗い時は、はっきり。`<section>` などに直接付ける時にも使う。
 */
export const PANEL = "rounded-card bg-surface ring-1 ring-line/50 dark:ring-line/70";

/**
 * 面の中か（`PageCell`・`PageStage` などの、`PANEL` の中）。中に置いた一覧（`LineList`）は、自分の面を持たず、
 * 行の線だけになる（面の中に、面を重ねない）。
 */
export const InPanel = createContext(false);

/**
 * はちみつ色が、ほのかに差した窓の地（絵を入れる所）。面の色に、はちみつ色を少し混ぜる。
 * 明るい時はクリーム、暗い時はあたたかいこげ茶になる（`sun-wash` は、暗い時に緑がかって見えるので使わない）。
 */
export const WARM_WELL = "bg-[color-mix(in_srgb,var(--color-sun)_18%,var(--color-surface))]";
