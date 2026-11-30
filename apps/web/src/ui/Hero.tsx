import { type ReactNode, useEffect, useState } from "react";
import { WEEKDAYS } from "../time";
import { CARD } from "./Card";
import { cx } from "./cx";
import { Roll } from "./motion";

/**
 * ホームのいちばん上の、大きな面。後ろで、声の輪（comu の印）が、ゆっくり漂う。
 * 中身（ここがどこか・時計・主なボタン）は、置く側が決める。
 */
export function Hero({
  className,
  children,
  "aria-label": label,
}: {
  className?: string;
  children: ReactNode;
  /** 面の名前（読み上げ用）。 */
  "aria-label"?: string;
}) {
  return (
    <section aria-label={label} className={cx(CARD, "relative isolate overflow-hidden", className)}>
      <VoiceRings />
      {children}
    </section>
  );
}

/** 声が広がっていく輪。右の端から、こちらへ届く。飾り。 */
function VoiceRings() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 -right-40 -z-1 size-[34rem] -translate-y-1/2"
    >
      <div className="absolute inset-0 animate-drift">
        {["inset-0", "inset-14", "inset-28", "inset-42"].map((inset) => (
          <span
            key={inset}
            className={cx("absolute rounded-full border-[1.6rem] border-well", inset)}
          />
        ))}
      </div>
    </div>
  );
}

/** いまの時刻を、分が変わるたびに返す（次の分の頭に合わせて描き直す）。 */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), 60_000 - (now.getTime() % 60_000) + 50);
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}

/** 時計と日付。分が変わると、数字がめくれる。「:」は、ゆっくり点滅する。 */
export function Clock({ className }: { className?: string }) {
  const now = useMinute();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return (
    <time
      dateTime={`${hours}:${minutes}`}
      className={cx("flex shrink-0 flex-col font-display font-extrabold", className)}
    >
      <span className="sr-only">{`${now.getHours()} 時 ${now.getMinutes()} 分`}</span>
      <span aria-hidden="true" className="flex items-center text-4xl leading-none tabular-nums">
        <Roll value={hours} />
        <span className="animate-blink px-[0.06em] pb-[0.12em] text-frame">:</span>
        <Roll value={minutes} />
      </span>
      <span className="pt-1.5 text-base text-ink-soft">
        {now.getMonth() + 1} 月 {now.getDate()} 日（{WEEKDAYS[now.getDay()]}）
      </span>
    </time>
  );
}

/** あいさつ（朝・昼・夜）。 */
export function greetingAt(hour: number): string {
  if (hour >= 5 && hour < 10) return "おはようございます";
  if (hour >= 10 && hour < 18) return "こんにちは";
  return "こんばんは";
}
