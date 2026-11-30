import type { ReactNode } from "react";
import type { Sky } from "../screens/home/weather";
import { cx } from "./cx";

const CLOUD = "fill-well";
/** 雲（絵の下 3 分の 2 に置く）。`up` で、雨や雪を下に描く分だけ上げる。 */
function cloud(up = 0) {
  return (
    <path
      d="M19 49a11 11 0 0 1-1.5-21.9A15 15 0 0 1 46.3 23a12 12 0 0 1-.8 26Z"
      transform={up === 0 ? undefined : `translate(0 ${-up})`}
      className={CLOUD}
    />
  );
}

/** 日（丸と、8 本の光）。`cx`・`cy`・`r` で、置く所と大きさを決める。 */
function sun(x: number, y: number, r: number) {
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
    const turn = (angle * Math.PI) / 180;
    const from = r + 4;
    const to = r + 8.5;
    return `M${(x + Math.cos(turn) * from).toFixed(1)} ${(y + Math.sin(turn) * from).toFixed(1)}L${(x + Math.cos(turn) * to).toFixed(1)} ${(y + Math.sin(turn) * to).toFixed(1)}`;
  });
  return (
    <>
      <path d={rays.join("")} className="stroke-sun-deep" />
      <circle cx={x} cy={y} r={r} className="fill-sun" />
    </>
  );
}

/** 三日月。 */
function moon(x: number, y: number, scale = 1) {
  return (
    <path
      d="M10 -14a15 15 0 1 0 6 26A13 13 0 0 1 10 -14Z"
      transform={`translate(${x} ${y}) scale(${scale})`}
      className="fill-sun-light"
    />
  );
}

/** 絵の中身（64×64）。`night` は、晴れの時に、日の代わりに月を出す。 */
const SKIES: Record<Sky, (night: boolean) => ReactNode> = {
  clear: (night) => (night ? moon(30, 33, 1.3) : sun(32, 32, 12)),
  partly: (night) => (
    <>
      {night ? moon(40, 22, 0.8) : sun(42, 21, 8)}
      {cloud()}
    </>
  ),
  cloudy: () => (
    <>
      <path
        d="M30 30a9 9 0 0 1 2-17.5 12 12 0 0 1 22.5 3.5A9.5 9.5 0 0 1 53 34"
        className="fill-line"
      />
      {cloud()}
    </>
  ),
  fog: () => (
    <>
      {cloud(9)}
      <path d="M12 47h40M17 55h30" className="stroke-line-strong" />
    </>
  ),
  drizzle: () => (
    <>
      {cloud(9)}
      <path d="M23 48v.1M32 52v.1M41 48v.1M27.5 57v.1M36.5 57v.1" className="stroke-frame" />
    </>
  ),
  rain: () => (
    <>
      {cloud(9)}
      <path d="m24 46-3 9M33.5 46l-3 9M43 46l-3 9" className="stroke-frame" />
    </>
  ),
  snow: () => (
    <>
      {cloud(9)}
      <g className="fill-surface stroke-frame" strokeWidth="2.4">
        <circle cx="22" cy="50" r="3" />
        <circle cx="33" cy="55" r="3" />
        <circle cx="44" cy="50" r="3" />
      </g>
    </>
  ),
  thunder: () => (
    <>
      {cloud(9)}
      <path d="M35 39 26 51h7l-3 10 11-13.5h-7.5L37 39Z" className="fill-sun" />
    </>
  ),
};

/**
 * 天気の絵（晴れ・くもり・雨・雪・雷・霧）。自分で描いた線画で、外の画像は使わない。
 * 飾りなので読み上げない（隣に、言葉で天気を書く）。大きさは、置く側が `className` で決める（正方形）。
 */
export function WeatherPicture({
  sky,
  night = false,
  className,
}: {
  sky: Sky;
  night?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("aspect-square shrink-0 text-ink", className)}
    >
      {SKIES[sky](night)}
    </svg>
  );
}
