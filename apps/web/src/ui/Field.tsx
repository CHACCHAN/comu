import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useId } from "react";
import { cx } from "./cx";
import { ChevronDownIcon } from "./icons";

const CONTROL =
  "min-h-touch w-full rounded-md border-[1.5px] border-line-strong bg-surface px-4 text-ink " +
  "placeholder:text-ink-soft/70 aria-invalid:border-danger";

type FieldProps = {
  label: string;
  /** 入力の助けになる一言。 */
  hint?: string;
  /** 入力の誤り。あれば欄を朱にして、下に出す。 */
  error?: string;
};

function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, { hint, error }: FieldProps): string | undefined {
  return cx(hint && `${id}-hint`, error && `${id}-error`) || undefined;
}

/** 1 行の入力欄。ラベルは必ず付ける。`digits` を付けると、番号を入れる欄（大きい数字）になる。 */
export function TextField({
  label,
  hint,
  error,
  digits = false,
  className,
  ...rest
}: FieldProps & InputHTMLAttributes<HTMLInputElement> & { digits?: boolean }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { label, hint, error })}
        inputMode={digits ? "numeric" : undefined}
        className={cx(
          CONTROL,
          digits ? "py-1 font-display text-2xl font-bold tracking-[0.3em]" : "text-base",
          className,
        )}
        {...rest}
      />
    </Field>
  );
}

/** 選ぶ欄。端末に備わった選び方（Android・iOS の一覧）をそのまま使う。 */
export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { label, hint, error })}
          className={cx(CONTROL, "appearance-none pr-12 text-base", className)}
          {...rest}
        >
          {children}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-ink-soft" />
      </div>
    </Field>
  );
}
