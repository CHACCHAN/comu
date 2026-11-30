import type { ReactNode } from "react";
import { WARM_WELL } from "./Card";
import { cx } from "./cx";
import { BangIcon, CheckIcon, InfoMarkIcon } from "./icons";

type Tone = "info" | "ok" | "danger";

const TONE: Record<Tone, { box: string; badge: string }> = {
  info: { box: "border-line bg-well", badge: "bg-frame text-on-frame" },
  // 緑は通話の「出る」のために空けてあるので、うまくいった知らせは、はちみつ色の丸に印で出す（下の知らせ（Toast）と同じ）
  ok: { box: `border-sun-deep/35 ${WARM_WELL}`, badge: "bg-sun text-on-sun" },
  danger: { box: "border-danger/45 bg-danger-wash", badge: "bg-danger text-on-danger" },
};

/**
 * その場に出す知らせ（うまくいかなかった理由・気をつけること）。やわらかい色の面に、丸い印と短い言葉。
 * 跳ねて出て、丸い印が 1 度だけ弾む。色だけにせず、印を付ける。
 * `picture` を渡すと、丸い印の代わりに、絵（src/ui/Picture.tsx など）を置く。
 */
export function Notice({
  tone = "info",
  picture,
  children,
}: {
  tone?: Tone;
  picture?: ReactNode;
  children: ReactNode;
}) {
  const TheIcon = tone === "ok" ? CheckIcon : tone === "danger" ? BangIcon : InfoMarkIcon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(
        "flex animate-pop items-center gap-3.5 rounded-md border-[0.09rem] p-3.5 pr-5 text-base leading-snug md:gap-4 md:p-4 md:pr-6 md:text-lg md:leading-snug",
        TONE[tone].box,
      )}
    >
      {picture !== undefined ? (
        <span
          aria-hidden="true"
          className="flex shrink-0 animate-hop items-center justify-center rounded-sm bg-surface p-1.5 [animation-delay:180ms]"
        >
          {picture}
        </span>
      ) : (
        <span
          className={cx(
            "flex size-9 shrink-0 animate-hop items-center justify-center rounded-full md:size-11 [animation-delay:180ms]",
            TONE[tone].badge,
          )}
        >
          <TheIcon className="size-5 md:size-6" />
        </span>
      )}
      <div className="min-w-0 flex-1 font-bold">{children}</div>
    </div>
  );
}
