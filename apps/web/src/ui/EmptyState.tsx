import type { ReactNode } from "react";
import { CARD, WARM_WELL } from "./Card";
import { cx } from "./cx";
import { RoomPicture } from "./RoomPicture";

/**
 * まだ何も無い時の案内。やわらかい絵と、大きな一言。次にすることを 1 つだけ示す。
 * 絵（`picture`。渡さなければ、灯りの点いた家）は、あたたかい色の窓の中で、ゆっくり浮き沈みする。
 * `children` は、短い 1 行にする（説明の段落にしない）。
 * クライアント（ふつうの Web の形）では、細い線の箱に、左に小さな絵の升、右に一言と次にすること（ダイアログの頭と同じ形）。
 * 絵は浮き沈みさせず、窓の色・光の輪も付けない。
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
    <div
      className={cx(
        CARD,
        "flex animate-pop flex-col items-center gap-4 px-6 py-8 text-center sm:px-10 md:gap-5 md:py-10",
        "web:animate-none web:flex-row web:items-stretch web:gap-0 web:rounded-none web:p-0 web:text-left web:shadow-none web:sm:px-0 web:md:gap-0 web:md:py-0",
      )}
    >
      <span
        className={cx(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg px-10 py-6 md:px-14 md:py-8",
          WARM_WELL,
          "web:rounded-none web:border-line web:border-r web:bg-transparent web:p-3 web:md:px-5 web:md:py-4",
        )}
      >
        {/* 窓の奥の、ほのかな光の輪（飾り） */}
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.25rem] border-surface/40 web:hidden"
        />
        <span className="relative flex animate-bob web:animate-none web:[&>svg]:h-12 web:[&>svg]:w-auto web:md:[&>svg]:h-14">
          {picture ?? <RoomPicture name="" lit className="h-24 w-30 md:h-28 md:w-35" />}
        </span>
      </span>
      <div className="flex flex-col items-center gap-4 md:gap-5 web:min-w-0 web:flex-1 web:items-start web:justify-center web:gap-1.5 web:px-4 web:py-3 web:md:gap-2 web:md:px-6 web:md:py-4">
        <h2 className="font-display text-xl font-extrabold leading-snug sm:text-2xl md:text-3xl web:text-lg web:sm:text-lg web:md:text-xl">
          {title}
        </h2>
        {children && (
          <p className="max-w-[32em] text-base text-ink-soft md:text-xl md:leading-relaxed web:md:text-base">
            {children}
          </p>
        )}
        {action && (
          <div className="flex flex-wrap justify-center gap-3 pt-1 web:justify-start web:pt-2">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}
