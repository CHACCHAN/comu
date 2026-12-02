import { WEEKDAYS } from "../../time";
import { cx } from "../../ui/cx";
import { useMinute } from "../../ui/Hero";
import { PinIcon } from "../../ui/icons";
import { Roll } from "../../ui/motion";
import { Plate } from "../../ui/Plate";

/** この画面を出しているタブレットの、部屋と名前。時計の上に、部屋を小さく出す。 */
export type HomeOwner = { roomName: string; deviceName: string };

/**
 * 時計と日付。カードにはせず、地の上に、大きな数字だけを置く（いちばん遠くから見る物なので）。
 * 数字は、面の広さいっぱいの大きさにする（面の幅と高さで決める。`cqw`・`cqh`）。分が変わると、数字がめくれる。
 * 上に、このタブレットの部屋の表札を小さく添える（レールにも「ここ」と出ているので、小さく）。
 * `full`（広げた時）は、まん中に寄せる。
 */
export function ClockWidget({ owner, full = false }: { owner: HomeOwner; full?: boolean }) {
  const now = useMinute();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return (
    <section
      aria-label="時計"
      className={cx(
        "flex h-full min-h-0 flex-col justify-center gap-1 overflow-hidden px-2 py-1 [container-type:size]",
        full ? "items-center text-center" : "items-start",
      )}
    >
      <Plate className="shrink-0">
        <PinIcon className="mr-1.5 inline size-[1.1em] -translate-y-[0.1em]" />
        {owner.roomName}
      </Plate>
      <time
        dateTime={`${hours}:${minutes}`}
        className={cx("flex min-h-0 flex-col", full ? "items-center" : "items-start")}
      >
        <span className="sr-only">{`${now.getHours()} 時 ${now.getMinutes()} 分`}</span>
        <span
          aria-hidden="true"
          className={cx(
            "-ml-[0.04em] flex items-center font-display font-medium leading-none tracking-[-0.02em] tabular-nums",
            // 面の幅（4 字と「:」で、およそ 2.7 字分）と、高さ（上下の字の分を引く）の、小さい方に合わせる
            "[font-size:clamp(3rem,min(35cqw,calc((100cqh-6.5rem)*0.95)),16rem)]",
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
    </section>
  );
}
