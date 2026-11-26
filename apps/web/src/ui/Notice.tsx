import type { ReactNode } from "react";
import { cx } from "./cx";
import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

type Tone = "info" | "ok" | "danger";

const TONE: Record<Tone, { box: string; icon: string }> = {
  info: { box: "bg-ai-wash", icon: "text-ai" },
  ok: { box: "bg-ok-wash", icon: "text-ok" },
  danger: { box: "bg-danger-wash", icon: "text-danger" },
};

/** その場に出す知らせ（うまくいかなかった理由・気をつけること）。 */
export function Notice({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  const TheIcon = tone === "ok" ? CheckIcon : tone === "danger" ? AlertIcon : InfoIcon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx("flex gap-3 rounded-md p-4 text-base", TONE[tone].box)}
    >
      <TheIcon className={cx("mt-0.5 size-6 shrink-0", TONE[tone].icon)} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
