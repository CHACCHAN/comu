import { usePresence } from "motion/react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { cx } from "./cx";
import { CloseIcon } from "./icons";

type Props = {
  title: string;
  /** 見出しの帯の色。`danger` は、削除を確かめる時だけ。 */
  tone?: "navy" | "danger";
  /** 広い画面での幅。`wide` は、並べて見る物（ホームの配置・写真の並び）の時。 */
  size?: "md" | "wide";
  /**
   * いったん引っ込める（中身と、入れかけの値は、そのまま持っておく）。false に戻すと、また前に出る。
   * 後ろの画面に出る物を、確かめる時に使う（地震情報の知らせを、試しに出す）。
   */
  away?: boolean;
  /** 閉じるボタン・Esc・戻るボタン・外側を押した時に呼ばれる。開け閉めは親が決める。 */
  onClose: () => void;
  children: ReactNode;
};

/** 閉じる動きの長さ（index.css の `.dialog-panel[data-closing]` と合わせる）。 */
const CLOSE_MS = 140;

/**
 * 前に出て、後ろを押せなくする画面（ブラウザの `<dialog>`）。紺の見出しの帯と、白い中身。
 * 親が出している間だけ開く。スマホでは下から出るシート、広い画面では中央に跳ねて出る。
 * 親が `<Presence>`（src/ui/motion.tsx）で包んでいれば、閉じる時にも短い動きが付く。
 */
export function Dialog({
  title,
  tone = "navy",
  size = "md",
  away = false,
  onClose,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [present, safeToRemove] = usePresence();
  /** 1 度は、前に出したか（最初に入れる欄へ行くのは、初めの 1 度だけ）。 */
  const shown = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (away) {
      if (dialog.open) dialog.close();
      return;
    }
    if (dialog.open) return;
    dialog.showModal();
    if (shown.current) return;
    shown.current = true;
    // 最初に入れる欄がある時は、そこから始める（`data-autofocus` を付けた欄）
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [away]);

  // 親が消したら、閉じる動きが終わるのを待ってから、本当に消える
  useEffect(() => {
    if (present) return;
    const timer = setTimeout(safeToRemove, CLOSE_MS);
    return () => clearTimeout(timer);
  }, [present, safeToRemove]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 外側を押して閉じるのと同じことは、キーボードでは Esc（onCancel）と閉じるボタンでできる
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-closing={present ? undefined : true}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // 中身は下の div が覆っているので、dialog 自身に届くのは外側（幕）を押した時だけ
        if (event.target === event.currentTarget) onClose();
      }}
      className={cx(
        "dialog-panel fixed inset-0 mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-full overflow-hidden",
        "rounded-t-lg bg-surface shadow-raised",
        "sm:m-auto sm:rounded-lg",
        size === "wide" ? "sm:max-w-[min(64rem,calc(100vw-3rem))]" : "sm:max-w-md",
      )}
    >
      {/* 見出しの帯は動かさず、中身だけを送る（スクロールの棒が、帯や角の丸みにかからない） */}
      <div className="flex max-h-[92dvh] flex-col">
        <div
          className={cx(
            "flex min-h-16 shrink-0 items-center justify-between gap-3 py-2 pr-2 pl-5 sm:pl-7",
            tone === "danger" ? "bg-danger text-on-danger" : "bg-navy text-on-navy",
          )}
        >
          <h2 id={titleId} className="font-display text-xl font-extrabold leading-snug">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="pressable flex size-touch shrink-0 items-center justify-center rounded-full hover:bg-current/15 active:bg-current/15 focus-visible:outline-current"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-7">
          {children}
        </div>
      </div>
    </dialog>
  );
}

/**
 * ダイアログのいちばん上に置く、絵と一言。これから何をするのか（何が起きるのか）を、言葉より先に絵で見せる。
 * `tone` が `danger` の時は、削除の確かめ（うすい赤の地）。
 */
export function DialogLead({
  picture,
  tone = "plain",
  children,
}: {
  picture: ReactNode;
  tone?: "plain" | "danger";
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex items-center gap-4 rounded-md p-3 pr-4",
        tone === "danger" ? "bg-danger-wash" : "bg-well",
      )}
    >
      <span className="flex shrink-0 animate-pop items-center justify-center rounded-sm bg-surface p-2 [animation-delay:120ms]">
        {picture}
      </span>
      <div className="min-w-0 text-ink-soft">{children}</div>
    </div>
  );
}

/** ダイアログの下に並べるボタンの列。スマホでは縦に積み、主なボタンを上にする。 */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">{children}</div>;
}
