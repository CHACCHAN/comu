import { cx } from "./cx";

/** 「comu」の字。右肩に、灯りを 1 つ点ける。 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-start whitespace-nowrap font-display font-extrabold tracking-tight text-ink",
        className,
      )}
    >
      comu
      <span
        aria-hidden="true"
        className="mt-[0.18em] ml-[0.08em] size-[0.26em] rounded-full bg-lamp ring-[0.09em] ring-lamp/35"
      />
    </span>
  );
}
