import { useId } from "react";
import { cx } from "./cx";
import { CheckIcon } from "./icons";

/**
 * いくつでも選べる札の並び（ニュースの分野など）。選んである札は、青い地に、チェックの印。
 * 本物の入力（チェックボックス）は、見えないまま札に重ねてある（キーボード・読み上げは、ふつうのチェックボックスと同じ）。
 */
export function CheckChips<T extends string>({
  label,
  hint,
  choices,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  choices: ReadonlyArray<{ id: T; name: string }>;
  value: ReadonlySet<T>;
  onChange: (next: Set<T>) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined} className="flex flex-col gap-1.5">
      <legend className="font-display font-extrabold">{label}</legend>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {choices.map((choice) => {
          const checked = value.has(choice.id);
          return (
            <label
              key={choice.id}
              className={cx(
                "pressable relative inline-flex min-h-touch cursor-pointer select-none items-center gap-1.5 rounded-full border-[0.12rem] pr-4 pl-3 font-display font-extrabold transition-colors duration-150",
                "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2",
                checked
                  ? "border-frame-deep bg-frame text-on-frame"
                  : "border-line-strong bg-surface text-ink",
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => {
                  const next = new Set(value);
                  if (event.target.checked) next.add(choice.id);
                  else next.delete(choice.id);
                  onChange(next);
                }}
                // 本物の入力は、見えないまま、札の全体に重ねる（押す所が、そのまま入力になる）
                className="absolute inset-0 z-10 size-full cursor-pointer rounded-full opacity-0"
              />
              <span
                aria-hidden="true"
                className={cx(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border-[0.12rem]",
                  checked ? "border-on-frame bg-on-frame text-frame" : "border-line-strong",
                )}
              >
                {checked && <CheckIcon className="size-4 animate-pop" />}
              </span>
              {choice.name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
