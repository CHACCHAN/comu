import { useContext, useId } from "react";
import { InPanel } from "./Card";
import { ChoiceList, ChoiceRow } from "./ChoiceRow";
import { cx } from "./cx";
import { FORM_LABEL, FORM_NOTE, ROW_LABEL } from "./Field";

/**
 * いくつでも選べる並び（ニュースの分野など）。形は、選ぶ行の並び（`ChoiceList`・`ChoiceRow`。iOS の「設定」の、
 * ✓ の付く行）: 丸い面に、名前の行が並び、選んである行の右の端に ✓。広い画面では 2 列。
 * 名前（`label`）は、面の外の左上に、小さめの字。`hint` は、その下の 1 言。
 * 入力の組（`FieldGroup` の面）の中では、名前と 1 言が、組の面の中の字になり、行は、組の面の端から端まで並ぶ。
 * 中は、本物のチェックボックス（キーボード・読み上げは、ふつうのチェックボックスと同じ）。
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
  const flush = useContext(InPanel);
  return (
    <fieldset
      aria-describedby={hint ? `${id}-hint` : undefined}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <legend className={cx(flush ? ROW_LABEL : FORM_LABEL, "float-left w-full")}>{label}</legend>
      {hint && (
        <p id={`${id}-hint`} className={cx(FORM_NOTE, flush ? "pb-1.5" : "px-4 md:px-5")}>
          {hint}
        </p>
      )}
      {/* 組の面の中では、行が取った余白の分だけ、外へ広げる（面の端から端まで。下は、面の下の端まで） */}
      <ChoiceList as="ul" columns={2} className={flush ? "-mx-4 -mb-2.5 md:-mx-5" : undefined}>
        {choices.map((choice) => (
          <ChoiceRow
            key={choice.id}
            type="checkbox"
            label={choice.name}
            checked={value.has(choice.id)}
            onChoose={(checked) => {
              const next = new Set(value);
              if (checked) next.add(choice.id);
              else next.delete(choice.id);
              onChange(next);
            }}
          />
        ))}
      </ChoiceList>
    </fieldset>
  );
}
