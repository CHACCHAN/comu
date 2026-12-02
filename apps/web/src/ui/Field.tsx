import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  useId,
  useState,
} from "react";
import { cx } from "./cx";
import { BangIcon, ChevronDownIcon } from "./icons";

/**
 * 入力欄。面から一段へこんだ、くぼみの色。選ぶと、枠が骨組みの色（明るい時はココア、暗い時はクリーム）になり、
 * まわりに、うすい光の輪が出る。誤りがあると、枠が赤く太くなる。広い画面では、64px の高さ。
 */
const CONTROL =
  "min-h-touch w-full rounded-sm border-[0.14rem] border-line-strong bg-well px-4 text-ink md:min-h-touch-lg md:px-5 " +
  "outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-soft/70 " +
  "focus:border-frame focus:ring-[0.3rem] focus:ring-frame/15 " +
  "aria-invalid:border-[0.18rem] aria-invalid:border-danger aria-invalid:focus:ring-danger/15 " +
  // クライアント（ふつうの Web の形）: 面の色に、細い線の枠
  "client:rounded-none client:border client:bg-surface client:focus:ring-[0.2rem] client:md:text-base";

type FieldProps = {
  label: string;
  /** 入力の助けになる一言。 */
  hint?: string;
  /** 入力の誤り。あれば欄の枠を赤くして、すぐ下に、欄を指す吹き出しで出す。 */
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
    <div className="flex flex-col gap-1.5 md:gap-2">
      <label
        htmlFor={id}
        className="font-display font-extrabold md:text-lg client:font-bold client:md:text-base"
      >
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft md:text-base">
          {hint}
        </p>
      )}
      {children}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/**
 * 入力の誤り。欄のすぐ下に、欄を指す吹き出しで出す。出た時に 1 度だけ左右に揺れて、見落とさせない。
 * 大きな声にはしない（赤の地ではなく、うすい赤の地に、赤い字と丸い印）。
 */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id}
      className="relative mt-1 flex animate-wiggle items-start gap-2 rounded-sm bg-danger-wash py-2 pr-3 pl-2 text-sm font-bold text-danger"
    >
      {/* 欄を指す、小さな三角 */}
      <span
        aria-hidden="true"
        className="absolute -top-1 left-5 size-2.5 rotate-45 rounded-[0.15rem] bg-danger-wash"
      />
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-danger text-on-danger">
        <BangIcon className="size-4" />
      </span>
      <span className="min-w-0 self-center">{children}</span>
    </p>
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
          digits
            ? "py-1 font-display text-2xl font-extrabold tracking-[0.3em]"
            : "text-base md:text-lg",
          className,
        )}
        {...rest}
      />
    </Field>
  );
}

/**
 * 決まった桁数の番号を入れる欄。タブレットに出ている番号と同じ形（1 桁ずつの札・3 桁ずつに分ける）で見せる。
 * 本物の入力は 1 つで、見えないまま札の上に重ねてある（ラベル・貼り付け・読み上げは、ふつうの入力欄と同じ）。
 * 数字だけにする・桁数で切るのは、呼ぶ側の `onChange` がする（`value` に入っている字を、そのまま札に出す）。
 */
export function CodeField({
  label,
  hint,
  error,
  length = 6,
  value,
  className,
  ...rest
}: FieldProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "value"> & { value: string; length?: number }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const { onFocus, onBlur, ...input } = rest;
  const chars = [...value].slice(0, length);
  const full = chars.length >= length;
  // 次に入る桁（全部入っていれば、最後の桁）
  const active = Math.min(chars.length, length - 1);
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className={cx("relative isolate w-full max-w-[22rem]", className)}>
        <input
          id={id}
          value={value}
          inputMode="numeric"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { label, hint, error })}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          // 字は札に出すので、入力そのものは見せない。入れる場所は、いつも末尾
          onSelect={(event) => {
            const field = event.currentTarget;
            if (field.selectionStart !== field.value.length) {
              field.setSelectionRange(field.value.length, field.value.length);
            }
          }}
          className="absolute inset-0 z-10 size-full cursor-text rounded-sm text-2xl opacity-0"
          {...input}
        />
        <div
          aria-hidden="true"
          className="flex font-display text-2xl font-extrabold leading-none tabular-nums"
        >
          {Array.from({ length }, (_, index) => {
            const char = chars[index];
            const here = focused && index === active;
            return (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: 桁の場所ごとに、中の字だけを入れ替える
                key={index}
                className={cx(
                  "flex h-14 min-w-0 flex-1 items-center justify-center rounded-sm transition-colors duration-150 md:h-16",
                  // 3 桁ずつに分ける
                  index > 0 && (index === length / 2 ? "ml-[5%]" : "ml-[2%]"),
                  error
                    ? "border-[0.16rem] border-danger bg-well"
                    : here
                      ? "border-[0.18rem] border-frame bg-surface ring-[0.25rem] ring-frame/15"
                      : full
                        ? "border-[0.12rem] border-frame bg-frame-wash"
                        : char !== undefined
                          ? "border-[0.12rem] border-line-strong bg-surface"
                          : "border-[0.12rem] border-line-strong bg-well",
                )}
              >
                {char !== undefined ? (
                  <span key={char} className="inline-block animate-roll">
                    {char}
                  </span>
                ) : (
                  // 次に入る所で点滅する、縦の棒（入力している間だけ）
                  here && <span className="h-7 w-[0.16rem] animate-blink rounded-full bg-frame" />
                )}
              </span>
            );
          })}
        </div>
      </div>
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
          className={cx(CONTROL, "appearance-none pr-12 text-base md:text-lg", className)}
          {...rest}
        >
          {children}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-4 size-6 -translate-y-1/2 text-ink-soft" />
      </div>
    </Field>
  );
}

/**
 * 入・切を選ぶスイッチ。つまみは台に載っていて、入り切りで、ばねで滑る。いまどちらかは、みぞの中の字（入・切）でも言う。
 * 何が起きるかを、下に 1 行で書く。
 */
export function SwitchField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-h-touch cursor-pointer items-center gap-4">
        <span className="flex-1 font-display font-extrabold md:text-lg">{label}</span>
        {/* 本物の入力は、見えないまま、つまみの上に重ねる（押す所が、そのまま入力になる） */}
        <span className="relative flex shrink-0">
          <input
            id={id}
            type="checkbox"
            role="switch"
            checked={checked}
            aria-checked={checked}
            aria-describedby={hint ? `${id}-hint` : undefined}
            onChange={(event) => onChange(event.target.checked)}
            className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
          />
          <span
            aria-hidden="true"
            className={cx(
              "relative flex h-11 w-[5.25rem] items-center rounded-full border-[0.12rem] p-1 font-display text-sm font-extrabold transition-colors duration-200",
              "peer-focus-visible:outline-3 peer-focus-visible:outline-focus peer-focus-visible:outline-offset-2",
              checked ? "border-frame-deep bg-frame" : "border-line-strong bg-well",
            )}
          >
            {/* みぞの中の字。つまみの無い側に出る */}
            <span
              className={cx(
                "absolute inset-y-0 left-0 flex w-11 items-center justify-center text-on-frame transition-opacity duration-200",
                checked ? "opacity-100" : "opacity-0",
              )}
            >
              入
            </span>
            <span
              className={cx(
                "absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-soft transition-opacity duration-200",
                checked ? "opacity-0" : "opacity-100",
              )}
            >
              切
            </span>
            {/* つまみ。下に、台の厚み */}
            <span
              className={cx(
                "relative size-8 rounded-full shadow-knob transition-[translate,background-color] duration-300 ease-spring",
                checked ? "translate-x-[2.6rem] bg-on-frame" : "bg-line-strong",
              )}
            />
          </span>
        </span>
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-soft md:text-base">
          {hint}
        </p>
      )}
    </div>
  );
}
