import type { ReactNode } from "react";
import { CARD } from "./Card";
import { cx } from "./cx";

/**
 * ホームに置く物の面（カード）。中身は、面の広さに合わせて出し分ける（`[container-type:size]`。
 * 面の高さは、置いた所で決まっている: 広い画面では、ます目。狭い画面では、置く側が決める）。
 */
export const TILE = cx(CARD, "flex h-full min-h-0 flex-col overflow-hidden [container-type:size]");

/** まだ出せる物が無い時（選んでいない・取れない・写真が無い）の、面の中身。絵と一言と、短い案内 1 行。 */
export function TileNote({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-5 text-center">
      <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-well text-ink-soft [&>svg]:size-8">
        {icon}
      </span>
      <p className="text-balance font-display text-xl font-extrabold leading-snug">{title}</p>
      {children && (
        <p className="max-w-[22em] text-balance text-lg leading-snug text-ink-soft">{children}</p>
      )}
    </div>
  );
}

/** 面の上の、静かな見出し（何の面か）。帯にはせず、うすい字で添えるだけ。 */
export function TileHeading({
  icon,
  aside,
  children,
}: {
  icon: ReactNode;
  /** 右に添える一言（出どころ・場所）。 */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-12 shrink-0 items-center gap-2.5 px-5 pt-3 text-ink-soft [&>svg]:size-7 [@container_(max-width:14rem)]:px-4">
      {icon}
      <h2 className="min-w-0 truncate font-display text-xl font-extrabold [@container_(max-width:14rem)]:text-lg">
        {children}
      </h2>
      {/* 狭い面では、出どころを出さない（見出しを先に） */}
      {aside && (
        <span className="ml-auto min-w-0 shrink truncate text-lg [@container_(max-width:24rem)]:hidden">
          {aside}
        </span>
      )}
    </div>
  );
}

/** 面の中の、区切りの線から下（つながっている台数・続きの見出し・これからの予報）。 */
export const TILE_FOOT = "border-line border-t pt-3";

/** 面の中で、分野や日を選ぶ札。選んである札は、骨組みの色。 */
export function TileChoice({
  chosen,
  onChoose,
  shape = "chip",
  children,
}: {
  chosen: boolean;
  onChoose: () => void;
  /** `chip` は、言葉だけの丸い札。`card` は、絵と言葉の入る、角の丸い札。 */
  shape?: "chip" | "card";
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={cx(
        "pressable border-[0.12rem] transition-colors duration-150",
        shape === "chip"
          ? "inline-flex min-h-touch items-center rounded-full px-5 font-display text-lg font-extrabold"
          : "flex min-h-touch-lg min-w-0 items-center justify-center gap-3 rounded-md px-3 py-2 [@container_(max-width:30rem)]:flex-col [@container_(max-width:30rem)]:items-start [@container_(max-width:30rem)]:gap-1",
        chosen
          ? shape === "chip"
            ? "border-frame-deep bg-frame text-on-frame"
            : "border-frame bg-frame-wash"
          : shape === "chip"
            ? "border-line-strong bg-surface text-ink"
            : "border-line bg-surface",
      )}
    >
      {children}
    </button>
  );
}
