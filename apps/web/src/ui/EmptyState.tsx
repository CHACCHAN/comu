import type { ReactNode } from "react";
import { CARD } from "./Card";
import { cx } from "./cx";
import { RoomPicture } from "./RoomPicture";

/**
 * まだ何も無い時の案内。次にすることを 1 つだけ示す。
 * 絵（`picture`。渡さなければ、灯りの点いた家）は、ゆっくり浮き沈みする。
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
        "flex animate-pop flex-col items-start gap-x-8 gap-y-5 px-5 py-6 sm:flex-row sm:items-center sm:px-8 sm:py-8",
      )}
    >
      <span className="flex shrink-0 items-center justify-center rounded-md bg-sun-wash px-6 py-5">
        <span className="flex animate-bob">
          {picture ?? <RoomPicture name="" lit className="h-20 w-25" />}
        </span>
      </span>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="font-display text-xl font-extrabold sm:text-2xl">{title}</h2>
        {children && <p className="max-w-[34em] text-ink-soft">{children}</p>}
        {action && <div className="pt-2">{action}</div>}
      </div>
    </div>
  );
}
