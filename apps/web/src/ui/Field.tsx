import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Switch } from "../liquid-glass/controls/Switch";
import { InPanel, PANEL } from "./Card";
import { cx } from "./cx";
import { BangIcon, ChevronDownIcon } from "./icons";
import { useThemeColor } from "./theme-color";

/*
 * 入力の欄。形は、iOS の「設定」のフォーム: 丸い面（まとまり）の中の行。
 *   ひとりで置いた欄 … 名前は、面の外の左上に、小さめの字。その下に、欄の面（丸い面 1 つ）。添え書きは、面の下。
 *   入力の組（`FieldGroup` の面）の中の欄 … 自分の面を持たず、組の面の中の 1 行になる（面の中に、面を重ねない）。
 * 選んだ欄は、面の縁が、骨組みの色になる。誤りがあると、赤い縁。
 */

/** 面の外の、左上の小さめの見出し（欄の名前・組の名前）。左は、面の中の字の始まりに揃える。 */
export const FORM_LABEL =
  "px-4 font-bold font-display text-base text-ink-soft leading-snug md:px-5 kiosk:text-xl";

/** 面の下（か、行の中の名前の下）の、添え書き。 */
export const FORM_NOTE = "text-sm text-ink-soft md:text-base kiosk:text-lg";

/** 行の中の、名前（面の中の字）。 */
export const ROW_LABEL = "font-bold font-display text-base leading-snug md:text-lg kiosk:text-xl";

/** 欄の面（ひとりで置いた欄）。選んだ時と、誤りの時に、縁の色が変わる。 */
const SURFACE = cx(
  PANEL,
  "flex min-h-14 items-stretch transition-shadow duration-150 kiosk:min-h-16",
  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-frame!",
  "has-[[aria-invalid]]:ring-2 has-[[aria-invalid]]:ring-danger!",
);

/** 入力そのもの（枠は、面が持つ）。 */
const INPUT =
  "min-w-0 flex-1 self-stretch bg-transparent text-base text-ink outline-none placeholder:text-ink-soft/70 md:text-lg";

type FieldProps = {
  label: string;
  /** 入力の助けになる一言。 */
  hint?: string;
  /** 入力の誤り。あれば欄の縁を赤くして、すぐ下に、欄を指す吹き出しで出す。 */
  error?: string;
};

/** ひとりで置いた欄の組み立て: 名前（面の外）・欄の面・添え書き・誤り。 */
function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={FORM_LABEL}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className={cx(FORM_NOTE, "px-4 md:px-5")}>
          {hint}
        </p>
      )}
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
      className="relative mt-1 flex animate-wiggle items-start gap-2 rounded-inset bg-danger-wash py-2 pr-3 pl-2 font-bold text-danger text-sm"
    >
      {/* 欄を指す、小さな三角 */}
      <span
        aria-hidden="true"
        className="absolute -top-1 left-5 size-2.5 rotate-45 bg-danger-wash"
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

/**
 * 1 行の入力欄。ラベルは必ず付ける。`digits` を付けると、番号を入れる欄（大きい数字）になる。
 * 入力の組の中では、名前の下に入力を置いた 1 行になる。
 */
export function TextField({
  label,
  hint,
  error,
  digits = false,
  className,
  ...rest
}: FieldProps & InputHTMLAttributes<HTMLInputElement> & { digits?: boolean }) {
  const id = useId();
  const row = useContext(InPanel);
  const input = (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, { label, hint, error })}
      inputMode={digits ? "numeric" : undefined}
      className={cx(
        INPUT,
        digits && "font-bold font-display text-2xl! tracking-[0.3em]",
        // 組の中の行: 選んでいる間は、下に、骨組みの色の線
        row
          ? "min-h-touch border-transparent border-b-2 focus-visible:border-frame aria-invalid:border-danger"
          : "px-4 md:px-5",
        className,
      )}
      {...rest}
    />
  );
  if (row) {
    return (
      <div className="flex min-w-0 flex-col">
        <label htmlFor={id} className={cx(FORM_NOTE, "font-bold")}>
          {label}
        </label>
        {input}
        {hint && (
          <p id={`${id}-hint`} className={FORM_NOTE}>
            {hint}
          </p>
        )}
        {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      </div>
    );
  }
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className={SURFACE}>{input}</div>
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
          className="absolute inset-0 z-10 size-full cursor-text rounded-inset text-2xl opacity-0"
          {...input}
        />
        <div
          aria-hidden="true"
          className="flex font-bold font-display text-2xl leading-none tabular-nums"
        >
          {Array.from({ length }, (_, index) => {
            const char = chars[index];
            const here = focused && index === active;
            return (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: 桁の場所ごとに、中の字だけを入れ替える
                key={index}
                className={cx(
                  "flex h-14 min-w-0 flex-1 items-center justify-center rounded-inset ring-1 transition-[box-shadow,background-color] duration-150 md:h-16",
                  // 3 桁ずつに分ける
                  index > 0 && (index === length / 2 ? "ml-[5%]" : "ml-[2%]"),
                  error
                    ? "bg-surface ring-2 ring-danger"
                    : here
                      ? "bg-surface ring-2 ring-frame"
                      : full
                        ? "bg-frame-wash ring-frame"
                        : char !== undefined
                          ? "bg-surface ring-line-strong"
                          : "bg-surface/60 ring-line",
                )}
              >
                {char !== undefined ? (
                  <span key={char} className="inline-block animate-roll">
                    {char}
                  </span>
                ) : (
                  // 次に入る所で点滅する、縦の棒（入力している間だけ）
                  here && <span className="h-7 w-0.5 animate-blink rounded-full bg-frame" />
                )}
              </span>
            );
          })}
        </div>
      </div>
    </Field>
  );
}

/**
 * 選ぶ欄。端末に備わった選び方（Android・iOS の一覧）をそのまま使う（本物の `<select>`）。
 * 入力の組の中では、左に名前、右に、いま選んである物（iOS の「設定」の、選ぶ行）。入りきらない時は、名前の下の段に回る。
 */
export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const row = useContext(InPanel);
  const select = (
    <select
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, { label, hint, error })}
      className={cx(
        "min-h-touch min-w-0 max-w-full cursor-pointer appearance-none truncate bg-transparent text-base outline-none md:text-lg",
        row
          ? // 幅は、選んである言葉の幅（`field-sizing`。短い値は、名前と同じ行に収まる。効かない端末では、いちばん長い選択肢の幅）
            "field-sizing-content rounded-inset pr-8 pl-2 text-right text-ink-soft [text-align-last:right] focus-visible:ring-2 focus-visible:ring-frame"
          : "flex-1 self-stretch pr-12 pl-4 text-ink md:pl-5",
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
  if (row) {
    return (
      <div className="flex min-w-0 flex-col">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4">
          <label htmlFor={id} className={ROW_LABEL}>
            {label}
          </label>
          {/* 名前の下の段に回った時も、右に寄せる */}
          <span className="relative -mr-2 ml-auto flex min-w-0 max-w-full">
            {select}
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-1.5 size-5 -translate-y-1/2 text-ink-soft" />
          </span>
        </div>
        {hint && (
          <p id={`${id}-hint`} className={FORM_NOTE}>
            {hint}
          </p>
        )}
        {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      </div>
    );
  }
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className={cx(SURFACE, "relative")}>
        {select}
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-4 size-6 -translate-y-1/2 text-ink-soft" />
      </div>
    </Field>
  );
}

/**
 * 入・切を選ぶスイッチ。1 行に、左に名前（と、何が起きるかの 1 行）、右に、スイッチ。行のどこを押しても、切り替わる。
 * スイッチは、Liquid Glass UI の `Switch`（`src/liquid-glass/controls/Switch.tsx`。ガラスのつまみが滑る。指で引いても動く）。
 * 入っている時のみぞは、灯りの色（点いている・入っている。色だけでなく、つまみの場所でも言う）。
 * ひとりで置いた時は、自分の面（丸い面 1 つ）を持つ。入力の組の中では、組の面の中の 1 行。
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
  const row = useContext(InPanel);
  const lamp = useThemeColor("lamp");
  const control = useRef<HTMLSpanElement>(null);
  // スイッチ（ライブラリの中のボタン）に、添え書きをつなぐ（ライブラリは、説明の id を受け取らない）
  useEffect(() => {
    const button = control.current?.querySelector('[role="switch"]');
    if (!button) return;
    if (hint) button.setAttribute("aria-describedby", `${id}-hint`);
    else button.removeAttribute("aria-describedby");
  }, [hint, id]);
  return (
    <div className={cx("flex min-w-0 flex-col", !row && cx(PANEL, "px-4 py-2 md:px-5"))}>
      {/* 名前は、スイッチのラベル（押すと、切り替わる。読み上げの名前にもなる） */}
      {/* biome-ignore lint/a11y/noLabelWithoutControl: 中の `Switch`（ライブラリ）が、スイッチのボタンを出す */}
      <label className="flex min-h-touch cursor-pointer items-center gap-4">
        <span className={cx(ROW_LABEL, "min-w-0 flex-1 text-balance")}>{label}</span>
        {/* スイッチのボタンは、ライブラリの大きさ（高さ 36px）のまま、上下に余白を足して、押す所を 48px にする（絵も、その分だけ下げる） */}
        <span
          ref={control}
          className="flex shrink-0 [&_[role=switch]]:box-content! [&_[role=switch]]:py-1.5! [&_canvas]:translate-y-1.5"
        >
          <Switch label="" size="lg" color={lamp} checked={checked} onChange={onChange} />
        </span>
      </label>
      {hint && (
        <p id={`${id}-hint`} className={cx(FORM_NOTE, "pb-1")}>
          {hint}
        </p>
      )}
    </div>
  );
}
