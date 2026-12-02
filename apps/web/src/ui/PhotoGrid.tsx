import type { ReactNode } from "react";
import { cx } from "./cx";
import { CheckIcon, ImageIcon } from "./icons";

/** 写真を、小さく、すき間なく並べる格子（スマホは 3 列。広い画面は 6 列まで）。 */
export function PhotoGrid({ children, ...rest }: { children: ReactNode; "aria-label"?: string }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 client:gap-1.5" {...rest}>
      {children}
    </ul>
  );
}

/**
 * 格子の 1 枚。`src` がまだ無い間は、絵の印。
 * `onToggle` を渡すと、押して選ぶ・外すボタンになる（選んだ写真は、骨組みの色の枠と、印。色だけにしない）。
 */
export function PhotoTile({
  src,
  alt,
  selected = false,
  disabled = false,
  onToggle,
}: {
  src: string | undefined;
  alt: string;
  selected?: boolean;
  disabled?: boolean;
  onToggle?: () => void;
}) {
  const picture = (
    <span className="flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-sm bg-well client:rounded-none">
      {src === undefined ? (
        <ImageIcon className="size-7 text-ink-soft" />
      ) : (
        <img src={src} alt={alt} className="size-full animate-fade object-cover" />
      )}
    </span>
  );
  if (!onToggle) return <li className="flex">{picture}</li>;
  return (
    <li className="flex">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={alt}
        disabled={disabled}
        onClick={onToggle}
        className={cx(
          "pressable relative flex w-full rounded-md p-1 outline-offset-2 transition-transform duration-200 client:rounded-none",
          selected ? "scale-[0.94] bg-frame client:scale-100" : "bg-transparent",
        )}
      >
        {picture}
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-2 right-2 flex size-8 items-center justify-center rounded-full border-[0.14rem] border-surface shadow-[var(--shadow-raised)] client:border client:shadow-none",
            selected ? "animate-pop bg-frame text-on-frame" : "bg-surface/80",
          )}
        >
          {selected && <CheckIcon className="size-5" />}
        </span>
      </button>
    </li>
  );
}
