import { type ReactNode, useEffect, useId, useRef } from "react";
import { cx } from "./cx";
import { CloseIcon } from "./icons";

type Props = {
  title: string;
  /** 閉じるボタン・Esc・戻るボタン・外側を押した時に呼ばれる。開け閉めは親が決める。 */
  onClose: () => void;
  children: ReactNode;
};

/**
 * 前に出て、後ろを押せなくする画面（ブラウザの `<dialog>`）。
 * 親が出している間だけ開く。スマホでは下から出るシート、広い画面では中央に出る。
 */
export function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // 最初に入れる欄がある時は、そこから始める（`data-autofocus` を付けた欄）
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 外側を押して閉じるのと同じことは、キーボードでは Esc（onCancel）と閉じるボタンでできる
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // 中身は下の div が覆っているので、dialog 自身に届くのは外側（幕）を押した時だけ
        if (event.target === event.currentTarget) onClose();
      }}
      className={cx(
        "fixed inset-0 mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-full overflow-y-auto overscroll-contain",
        "rounded-t-lg bg-surface shadow-raised",
        "sm:m-auto sm:max-w-md sm:rounded-lg",
        "animate-rise backdrop:animate-fade backdrop:bg-scrim",
      )}
    >
      <div className="flex flex-col gap-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="pt-2 text-xl font-bold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="-mt-1 -mr-2 flex size-touch shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-ai-wash active:bg-ai-wash"
          >
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** ダイアログの下に並べるボタンの列。スマホでは縦に積み、主なボタンを上にする。 */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">{children}</div>;
}
