import { WEEKDAYS } from "../../time";
import { cx } from "../../ui/cx";
import { greetingAt, Hero, useMinute } from "../../ui/Hero";
import { Roll } from "../../ui/motion";
import { Plate } from "../../ui/Plate";

/** この画面が、誰の（どこの）物か。時計の上に出す。 */
export type HomeOwner =
  | { kind: "device"; roomName: string; deviceName: string }
  | { kind: "user"; name: string };

/**
 * 時計と日付。上に、この画面がどこの物か（タブレットは部屋の名札、人はあいさつ）を出す。
 * 面が広い時は、数字を大きくする。分が変わると、数字がめくれる。
 */
export function ClockWidget({ owner }: { owner: HomeOwner }) {
  const now = useMinute();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return (
    <Hero
      aria-label="時計"
      className="flex h-full min-h-0 flex-col items-center justify-center gap-1.5 p-4 text-center [container-type:size]"
    >
      {owner.kind === "device" ? (
        <p className="flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span className="font-display font-extrabold text-ink-soft">ここは</span>
          <Plate>{owner.roomName}</Plate>
          <span className="font-display font-extrabold">{owner.deviceName}</span>
        </p>
      ) : (
        <p className="max-w-full truncate font-display font-extrabold text-ink-soft">
          {greetingAt(now.getHours())}、{owner.name} さん
        </p>
      )}
      <time
        dateTime={`${hours}:${minutes}`}
        className="flex shrink-0 flex-col items-center font-display font-extrabold"
      >
        <span className="sr-only">{`${now.getHours()} 時 ${now.getMinutes()} 分`}</span>
        <span
          aria-hidden="true"
          className={cx(
            "flex items-center text-4xl leading-none tabular-nums",
            "[@container_(min-width:19rem)_and_(min-height:11rem)]:text-5xl",
            "[@container_(min-width:30rem)_and_(min-height:17rem)]:text-6xl",
          )}
        >
          <Roll value={hours} />
          <span className="animate-blink px-[0.06em] pb-[0.12em] text-blue">:</span>
          <Roll value={minutes} />
        </span>
        <span className="pt-1.5 text-base text-ink-soft [@container_(min-width:19rem)_and_(min-height:11rem)]:text-lg">
          {now.getMonth() + 1} 月 {now.getDate()} 日（{WEEKDAYS[now.getDay()]}）
        </span>
      </time>
    </Hero>
  );
}
