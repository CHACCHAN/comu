import type { ReactNode } from "react";
import { cx } from "./cx";
import { CheckIcon, ImageIcon } from "./icons";

/** 写真を、小さく並べる格子（スマホは 3 列。広い画面は 6 列まで）。1 枚ずつ、角を丸める。 */
export function PhotoGrid({ children, ...rest }: { children: ReactNode; "aria-label"?: string }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" {...rest}>
      {children}
    </ul>
  );
}

/**
 * 格子の 1 枚。`src` がまだ無い間は、絵の印。
 * `onToggle` を渡すと、押して選ぶ・外すボタンになる（選んだ写真は、骨組みの色の輪と、角の印。色だけにしない）。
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
    <span className="flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-inset bg-well">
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
          "relative flex w-full rounded-inset outline-offset-2 active:opacity-70",
          selected && "ring-3 ring-frame",
        )}
      >
        {picture}
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-2 right-2 flex size-8 items-center justify-center rounded-full ring-1 ring-surface",
            selected ? "bg-frame text-on-frame" : "bg-surface/80",
          )}
        >
          {selected && <CheckIcon className="size-5" />}
        </span>
      </button>
    </li>
  );
}
