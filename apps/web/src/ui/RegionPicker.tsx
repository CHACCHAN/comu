import { type PointerEvent, useRef, useState } from "react";
import { cx } from "./cx";

/** 絵の中の範囲（左上と、幅・高さ。どれも、絵の幅・高さに対する割合 0〜1）。 */
export type Region = { x: number; y: number; width: number; height: number };

/** これより小さい範囲は、決めない（指が触れただけ）。api の決まり（0.05）と同じ。 */
const MIN_SIDE = 0.05;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function between(a: { x: number; y: number }, b: { x: number; y: number }): Region {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

const percent = (value: number) => `${value * 100}%`;

/**
 * 絵の上を、指かマウスでなぞって、四角い範囲を決める（車を見るカメラの「見る範囲」）。
 * 範囲の外は、暗くして見せる。`region` が null の時は、絵の全部（何も暗くしない）。
 * なぞり終えた時に `onChange` を呼ぶ。小さすぎる範囲（触れただけ）は、決めない。
 * キーボードでは、範囲を描けない。置く側が、「全体を見る」のボタンを添える。
 */
export function RegionPicker({
  src,
  alt,
  region,
  onChange,
  onError,
  disabled = false,
  className,
}: {
  src: string;
  /** 絵の説明（読み上げ）。 */
  alt: string;
  region: Region | null;
  onChange: (region: Region) => void;
  /** 絵を読めなかった時。 */
  onError?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [drawing, setDrawing] = useState<Region | null>(null);

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    };
  };

  const shown = drawing ?? region;

  return (
    <div className={cx("relative overflow-hidden rounded-inset bg-well", className)}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        onError={onError}
        className="block w-full select-none"
      />
      <div
        className={cx("absolute inset-0 touch-none", !disabled && "cursor-crosshair")}
        onPointerDown={(event) => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = point(event);
          setDrawing(null);
        }}
        onPointerMove={(event) => {
          if (start.current === null) return;
          setDrawing(between(start.current, point(event)));
        }}
        onPointerUp={(event) => {
          if (start.current === null) return;
          const next = between(start.current, point(event));
          start.current = null;
          setDrawing(null);
          if (next.width >= MIN_SIDE && next.height >= MIN_SIDE) onChange(next);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDrawing(null);
        }}
      >
        {shown && (
          <div
            aria-hidden="true"
            className="region-box pointer-events-none absolute rounded-md border-2 border-sun"
            style={{
              left: percent(shown.x),
              top: percent(shown.y),
              width: percent(shown.width),
              height: percent(shown.height),
            }}
          />
        )}
      </div>
    </div>
  );
}
