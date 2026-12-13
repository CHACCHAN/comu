import type { ReactNode } from "react";
import { PANEL } from "./Card";
import { cx } from "./cx";
import { RoomPicture } from "./RoomPicture";

/**
 * まだ何も無い時の案内。丸い面に、左に小さな絵の窓（4rem 角。`md` から 5rem）、右に一言と、次にすること（1 つだけ）。
 * 絵（`picture`。渡さなければ、灯りの点いた家）は、動かさない。
 * `children` は、短い 1 行にする（説明の段落にしない）。
 */
export function EmptyState({
  title,
  picture,
  children,
  action,
}: {
  title: string;
  picture?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={cx(PANEL, "flex items-center gap-4 p-4 md:gap-5 md:p-5")}>
      {/* 絵の大きさは、窓が決める（置く側の class より強く） */}
      <span className="flex size-16 shrink-0 items-center justify-center self-start rounded-inset bg-well md:size-20 [&_svg]:h-10! [&_svg]:w-auto! md:[&_svg]:h-12!">
        {picture ?? <RoomPicture name="" lit />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 md:gap-2">
        {/* 見出しは、言葉の切れ目で折る（「まだ部／屋が…」と切らない） */}
        <h2 className="font-display text-lg font-bold leading-snug [word-break:auto-phrase] md:text-xl">
          {title}
        </h2>
        {children && (
          <p className="max-w-[32em] text-base text-ink-soft leading-snug [word-break:auto-phrase]">
            {children}
          </p>
        )}
        {action && <div className="flex flex-wrap gap-3 pt-2">{action}</div>}
      </div>
    </div>
  );
}
