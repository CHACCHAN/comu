import { cx } from "../../ui/cx";
import { HomeClock } from "../../ui/Hero";
import { HOME_FACE, HomeCellAside } from "../../ui/HomeTile";
import { PinIcon } from "../../ui/icons";
import { PageNote } from "../../ui/WebPage";

/** この画面を出しているタブレットの、部屋と名前。時計の上に、部屋を出す。 */
export type HomeOwner = { roomName: string; deviceName: string };

/**
 * 時計と日付。上に、このタブレットの部屋の名前を、静かな 1 行で（「ここ」の印と）。その下に、升いっぱいの大きな数字。
 * 見出しは置かない（時計は、見れば分かる）。面は、ほかの升と同じ、丸い面（`HOME_FACE`）。`full`（広げた時）は、まん中に寄せる。
 */
export function ClockWidget({ owner, full = false }: { owner: HomeOwner; full?: boolean }) {
  return (
    <section aria-label="時計" className={HOME_FACE}>
      <div
        className={cx(
          "flex shrink-0 items-center gap-3",
          full ? "justify-center" : "justify-between",
        )}
      >
        <PageNote>
          <span className="inline-flex items-center gap-1.5">
            <PinIcon className="size-5 shrink-0" />
            {owner.roomName}
          </span>
        </PageNote>
        {!full && <HomeCellAside more />}
      </div>
      <HomeClock center={full} />
    </section>
  );
}
