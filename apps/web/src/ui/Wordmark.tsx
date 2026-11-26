import { cx } from "./cx";

/** 「comu」の字。 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "shrink-0 whitespace-nowrap font-display font-extrabold tracking-tight text-ink",
        className,
      )}
    >
      comu
    </span>
  );
}
