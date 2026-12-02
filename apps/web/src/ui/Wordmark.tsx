import { cx } from "./cx";

const SIZE = {
  /** クライアントの上の帯 */
  bar: "text-xl md:text-2xl",
  /** キオスクの上の帯（レールの色） */
  rail: "text-3xl md:text-4xl",
} as const;

/** 「comu」の字。右肩に、灯りを 1 つ点ける（点いた時に 1 度だけ跳ねる）。字の色は、置いた所の字の色。 */
export function Wordmark({
  size = "bar",
  className,
}: {
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-start whitespace-nowrap font-display font-extrabold tracking-tight",
        SIZE[size],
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
