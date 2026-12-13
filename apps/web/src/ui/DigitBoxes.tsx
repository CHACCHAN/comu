import { cx } from "./cx";

/**
 * 数字を、1 字ずつ升に入れて並べる。`group` 字ごとに、丸い面 1 つにまとめ（6 桁なら、3 字ずつ）、面の中の升の間は、細い線。
 * 大きさは、入れ物の幅で決まる（幅いっぱいに広がる。部屋の向こうからでも読める大きさ）。
 * 読み上げでは、1 つの物として `label` で名乗る（字を 1 つずつ読ませない）。
 * `value` が空の時は、空の升だけを出し、順に、ゆっくり明滅させる（用意している間。読み上げない）。
 */
export function DigitBoxes({
  value,
  length,
  group = 3,
  label,
}: {
  value: string;
  length: number;
  group?: number;
  /** 読み上げの名前（「番号 4 8 2 9 1 3」）。 */
  label: string;
}) {
  const chars = [...value];
  const blank = chars.length === 0;
  const groups = Array.from({ length: Math.ceil(length / group) }, (_, g) =>
    Array.from({ length: Math.min(group, length - g * group) }, (_, i) => g * group + i),
  );
  return (
    <div className="@container w-full">
      <p
        role="img"
        aria-label={label}
        aria-hidden={blank || undefined}
        className="flex w-full gap-[5%] font-bold font-display text-[clamp(2.25rem,13cqw,8rem)] leading-none tabular-nums"
      >
        {groups.map((indexes) => (
          <span
            key={indexes[0]}
            className="flex min-w-0 flex-1 overflow-hidden rounded-card bg-surface ring-1 ring-line-strong [&>*+*]:border-line [&>*+*]:border-l"
          >
            {indexes.map((index) => (
              <span
                key={index}
                style={blank ? { animationDelay: `${index * 0.18}s` } : undefined}
                className={cx(
                  "flex aspect-[4/5] min-w-0 flex-1 items-center justify-center",
                  blank && "animate-voice bg-well",
                )}
              >
                {chars[index]}
              </span>
            ))}
          </span>
        ))}
      </p>
    </div>
  );
}
