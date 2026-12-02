/**
 * 白い面（暗い時はこげ茶）の class。地の上に載る、平らな面。下の縁は、うすい線だけ（厚い「台」は、押せる物の印なので、
 * 押せない面には付けない）。`<section>` などに直接付ける時に使う。
 * 影は `var(--shadow-card)` を直に使う（`shadow-card` と書くと、Tailwind が明るい時の値を書き込んでしまい、
 * 暗い時の値（index.css の `:root[data-theme="dark"]`）に替わらない）。
 */
export const CARD = "rounded-lg border border-line bg-surface shadow-[var(--shadow-card)]";

/**
 * はちみつ色が、ほのかに差した窓の地（絵を入れる所）。面の色に、はちみつ色を少し混ぜる。
 * 明るい時はクリーム、暗い時はあたたかいこげ茶になる（`sun-wash` は、暗い時に緑がかって見えるので使わない）。
 */
export const WARM_WELL = "bg-[color-mix(in_srgb,var(--color-sun)_18%,var(--color-surface))]";
