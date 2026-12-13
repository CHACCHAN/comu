import type { ReactNode } from "react";
import { WARM_WELL } from "./Card";
import { cx } from "./cx";
import { BangIcon, CheckIcon, InfoMarkIcon } from "./icons";

type Tone = "info" | "ok" | "danger";

const TONE: Record<Tone, { box: string; badge: string }> = {
  info: { box: "bg-well ring-line", badge: "bg-frame text-on-frame" },
  // 緑は通話の「出る」のために空けてあるので、うまくいった知らせは、はちみつ色の丸に印で出す（下の知らせ（Toast）と同じ）
  ok: { box: `ring-sun-deep/35 ${WARM_WELL}`, badge: "bg-sun text-on-sun" },
  danger: { box: "bg-danger-wash ring-danger/45", badge: "bg-danger text-on-danger" },
};

/**
 * その場に出す知らせ（うまくいかなかった理由・気をつけること）。やわらかい色の、丸い面（面の中の小さな物の丸み）に、
 * 丸い印と短い言葉。すっと出る。色だけにせず、印を付ける。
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
        "flex animate-fade items-center gap-3.5 rounded-inset p-3.5 pr-5 text-base leading-snug ring-1 md:gap-4 md:p-4 md:pr-6 md:text-lg md:leading-snug",
        TONE[tone].box,
      )}
    >
      {picture !== undefined ? (
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center rounded-full bg-surface p-1.5"
        >
          {picture}
        </span>
      ) : (
        <span
          className={cx(
            "flex size-9 shrink-0 items-center justify-center rounded-full md:size-11",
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
