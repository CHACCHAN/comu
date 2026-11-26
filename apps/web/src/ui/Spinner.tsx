import { cx } from "./cx";

/** 待っている印。動きを減らす設定の端末では、止まった輪になる。 */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-block size-5 shrink-0 animate-spin rounded-full border-[2.5px] border-current border-r-transparent",
        className,
      )}
    />
  );
}
