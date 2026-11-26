import type { ReactNode } from "react";
import { cx } from "./cx";
import { BangIcon, CheckIcon, InfoMarkIcon } from "./icons";

type Tone = "info" | "ok" | "danger";

const TONE: Record<Tone, { box: string; badge: string }> = {
  info: { box: "border-blue-ink/30 bg-blue-wash", badge: "bg-blue text-on-blue" },
  // 緑は通話の「出る」のために空けてあるので、うまくいった知らせは、黄の丸に印で出す（下の知らせ（Toast）と同じ）
  ok: { box: "border-blue-ink/30 bg-blue-wash", badge: "bg-sun text-on-sun" },
  danger: { box: "border-danger/45 bg-danger-wash", badge: "bg-danger text-on-danger" },
};

/**
 * その場に出す知らせ（うまくいかなかった理由・気をつけること）。跳ねて出て、丸い印が 1 度だけ弾む。
 * 色だけにせず、印を付ける。
 */
export function Notice({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  const TheIcon = tone === "ok" ? CheckIcon : tone === "danger" ? BangIcon : InfoMarkIcon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(
        "flex animate-pop items-start gap-3 rounded-md border-[0.09rem] p-3.5 text-base",
        TONE[tone].box,
      )}
    >
      <span
        className={cx(
          "flex size-8 shrink-0 animate-hop items-center justify-center rounded-full [animation-delay:180ms]",
          TONE[tone].badge,
        )}
      >
        <TheIcon className="size-5" />
      </span>
      <div className="min-w-0 self-center">{children}</div>
    </div>
  );
}
