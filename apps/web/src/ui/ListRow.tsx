import type { ReactNode } from "react";

/** 一覧の 1 行。左に印、中に名前と補足、右に操作。 */
export function ListRow({
  icon,
  title,
  detail,
  badge,
  action,
}: {
  icon?: ReactNode;
  title: string;
  detail?: string;
  /** 名前の横に付ける印（「この端末」など）。幅が足りなければ、名前の下に回る。 */
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="flex min-h-[4.5rem] items-center gap-4 border-line border-t py-3 first:border-t-0">
      {icon && <span className="text-ink-soft">{icon}</span>}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold leading-snug">
          {title}
          {badge}
        </p>
        {detail && <p className="text-sm text-ink-soft">{detail}</p>}
      </div>
      {action}
    </li>
  );
}
