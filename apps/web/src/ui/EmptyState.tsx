import type { ReactNode } from "react";

/** まだ何も無い時の案内。次にすることを 1 つだけ示す。 */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border-2 border-line border-dashed px-6 py-8 sm:px-10 sm:py-12">
      <h2 className="text-xl font-bold">{title}</h2>
      {children && <p className="max-w-[34em] text-ink-soft">{children}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
