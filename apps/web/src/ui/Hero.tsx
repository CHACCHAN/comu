import { useEffect, useState } from "react";
import { WEEKDAYS } from "../time";
import { cx } from "./cx";
import { Roll } from "./motion";

/** いまの時刻を、分が変わるたびに返す（次の分の頭に合わせて描き直す）。 */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), 60_000 - (now.getTime() % 60_000) + 50);
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}

/**
 * ホームの大きな時計と日付（キオスクのホームの時計の升・広げた時計）。いちばん遠くから見る物なので、数字は、
 * 置いた所の広さいっぱいの大きさにする（置いた所の幅と高さで決める。`cqw`・`cqh`）。分が変わると、数字がめくれる。
 * 「:」は、ゆっくり点滅する（止まっていない印）。`center` は、まん中に寄せる（広げた時）。
 */
export function HomeClock({ center = false }: { center?: boolean }) {
  const now = useMinute();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return (
    // 数字の大きさを、この所の広さで決める（見出しを除いた、残りの広さ）
    <div
      className={cx(
        "flex min-h-0 flex-1 flex-col justify-center overflow-hidden [container-type:size]",
        center ? "items-center text-center" : "items-start",
      )}
    >
      <time
        dateTime={`${hours}:${minutes}`}
        className={cx("flex min-h-0 flex-col", center ? "items-center" : "items-start")}
      >
        <span className="sr-only">{`${now.getHours()} 時 ${now.getMinutes()} 分`}</span>
        <span
          aria-hidden="true"
          className={cx(
            "-ml-[0.04em] flex items-center font-display font-medium leading-none tracking-[-0.02em] tabular-nums",
            // 所の幅（4 字と「:」で、およそ 2.7 字分）と、高さ（下の日付の分を引く）の、小さい方に合わせる
            "[font-size:clamp(3rem,min(35cqw,calc((100cqh-3.25rem)*0.95)),16rem)]",
          )}
        >
          <Roll value={hours} />
          <span className="animate-blink px-[0.03em] pb-[0.1em] text-ink-soft">:</span>
          <Roll value={minutes} />
        </span>
        <span className="whitespace-nowrap pt-1 font-display text-2xl font-bold text-ink-soft [@container_(max-width:19rem)]:text-xl">
          {now.getMonth() + 1} 月 {now.getDate()} 日（{WEEKDAYS[now.getDay()]}）
        </span>
      </time>
    </div>
  );
}
