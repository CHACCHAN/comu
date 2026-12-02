import { cx } from "./cx";

/** 「comu」の字（上の帯・レールの上の端）。右肩に、灯りを 1 つ点ける。字の色は、置いた所の字の色。 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-start whitespace-nowrap font-display font-extrabold tracking-tight",
        "text-xl md:text-2xl",
        className,
      )}
    >
      comu
      <span
        aria-hidden="true"
        className="mt-[0.18em] ml-[0.08em] size-[0.26em] animate-hop rounded-full bg-lamp ring-[0.09em] ring-lamp/35 [animation-delay:500ms]"
      />
    </span>
  );
}
