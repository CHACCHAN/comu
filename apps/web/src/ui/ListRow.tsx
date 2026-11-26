import type { ReactNode } from "react";
import { Item } from "./motion";

/**
 * 一覧の 1 行。左に印（色は渡す側が決める）、中に名前と補足、右に操作。
 * `<Stagger as="ul">` の中に並べると、増えた・減った・並びが変わった時に動く。
 */
export function ListRow({
  icon,
  title,
  detail,
  badge,
  action,
}: {
  icon?: ReactNode;
  title: string;
  detail?: ReactNode;
  /** 名前の横に付ける印（「この端末」など）。幅が足りなければ、名前の下に回る。 */
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Item as="li" className="flex min-h-14 items-center gap-3 rounded-md bg-well px-3 py-2">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-bold leading-snug">
          {title}
          {badge}
        </p>
        {detail && <p className="text-sm leading-snug text-ink-soft">{detail}</p>}
      </div>
      {action}
    </Item>
  );
}
