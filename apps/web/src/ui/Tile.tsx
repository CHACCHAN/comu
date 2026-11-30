import { type ReactNode, useId } from "react";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";

/**
 * 押すと開く、小さな面（部屋・人の並び）。様子（絵・名前・つながるか）だけを見せ、操作（呼び出す・音を鳴らす）は、
 * 開いた先に置く（利用者が決めた。スマートホームのアプリのように、操作の前に 1 度開く）。
 * 面の全部が 1 つのボタン。読み上げる名前は `label`（例:「リビング」を開く）、様子は、その説明として読む。
 */
export function Tile({
  label,
  picture,
  title,
  status,
  current = false,
  onOpen,
}: {
  /** ボタンの名前（例: 「リビング」を開く）。 */
  label: string;
  /** 左上の絵。 */
  picture: ReactNode;
  /** 名前（部屋は表札）。 */
  title: ReactNode;
  /** いまの様子（つながるか）。 */
  status: ReactNode;
  /** この画面の物（タブレットが置いてある部屋）。縁を骨組みの色にする。 */
  current?: boolean;
  onOpen: () => void;
}) {
  const statusId = useId();
  return (
    <button
      type="button"
      aria-label={label}
      aria-describedby={statusId}
      onClick={onOpen}
      className={cx(
        "chunky tone-surface flex w-full flex-col items-start gap-2.5 rounded-lg p-3.5 text-left [--depth:0.36rem] sm:p-4 md:gap-3",
        current && "[--edge:var(--color-frame)] [--ledge:var(--color-frame)]",
      )}
    >
      <span className="flex w-full items-start justify-between gap-2">
        {picture}
        <ChevronRightIcon className="mt-1 size-7 shrink-0 text-ink-soft" />
      </span>
      <span className="max-w-full">{title}</span>
      <span id={statusId} className="w-full">
        {status}
      </span>
    </button>
  );
}
