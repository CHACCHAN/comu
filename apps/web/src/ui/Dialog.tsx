import { usePresence } from "motion/react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { cx } from "./cx";
import { CloseIcon } from "./icons";

type Props = {
  title: string;
  /** 見出しの帯の色。`danger` は、削除を確かめる時だけ。 */
  tone?: "band" | "danger";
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
 * 前に出て、後ろを押せなくする画面（ブラウザの `<dialog>`）。見出しの帯（`band`）と、白い（暗い時はこげ茶の）中身。
 * 角は大きく丸く（40px）、閉じるボタンは、帯の右に、印と言葉で置く。
 * 親が出している間だけ開く。スマホでは下から出るシート、広い画面では中央に跳ねて出る。
 * 親が `<Presence>`（src/ui/motion.tsx）で包んでいれば、閉じる時にも短い動きが付く。
 */
export function Dialog({
  title,
  tone = "band",
  size = "md",
  away = false,
  onClose,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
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

  // 見出しが変わった時（同じダイアログの中で、次の手順へ進んだ・戻った時）は、中身を、頭から見せる
  // biome-ignore lint/correctness/useExhaustiveDependencies: 見出しが変わるたびに、送った所を戻す
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [title]);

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
        "rounded-t-xl border-[0.09rem] border-line border-b-0 bg-surface shadow-[var(--shadow-raised)]",
        "sm:m-auto sm:rounded-xl sm:border-b-[0.09rem]",
        // クライアント（ふつうの Web の形）: 角を立て、影を付けない（細い線の枠だけ）
        "client:rounded-none client:border client:border-line-strong client:border-b-0 client:shadow-none client:sm:border-b",
        size === "wide" ? "sm:max-w-[min(64rem,calc(100vw-3rem))]" : "sm:max-w-[36rem]",
      )}
    >
      {/* 見出しの帯は動かさず、中身だけを送る（スクロールの棒が、帯や角の丸みにかからない） */}
      <div className="flex max-h-[92dvh] flex-col">
        <div
          className={cx(
            "relative flex min-h-18 shrink-0 items-center justify-between gap-3 py-2.5 pr-3 pl-6 sm:pl-8 md:min-h-20 md:pr-4",
            // クライアント: 帯にしない。面と同じ地に、見出しの字と、下の細い線（削除の確かめだけは、赤い帯のまま）
            "client:min-h-16 client:border-line client:border-b client:py-2 client:pr-2 client:pl-5 client:sm:pl-7 client:md:min-h-16 client:md:pr-3",
            tone === "danger"
              ? "bg-danger text-on-danger"
              : "bg-band text-on-band client:bg-surface client:text-ink",
          )}
        >
          {/* スマホの下から出るシートの、つまみの印（飾り） */}
          <span
            aria-hidden="true"
            className="absolute top-1.5 left-1/2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-current opacity-30 client:hidden sm:hidden"
          />
          <h2
            id={titleId}
            className="font-display text-xl font-extrabold leading-snug md:text-2xl md:leading-snug client:md:text-xl"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="pressable flex min-h-touch shrink-0 items-center justify-center gap-1.5 rounded-full bg-current/12 px-3 font-display font-extrabold hover:bg-current/20 active:bg-current/20 focus-visible:outline-current md:min-h-14 md:px-5 md:text-lg client:min-w-touch client:bg-transparent client:font-bold client:md:min-h-touch client:md:px-4 client:md:text-base"
          >
            <CloseIcon className="size-6 shrink-0" />
            {/* 狭い画面では、印だけを見せる（読み上げの名前は、どの幅でも「閉じる」） */}
            <span className="max-md:sr-only">閉じる</span>
          </button>
        </div>
        {/* 中の余白は p-5（広い画面は p-7）。端まで広げる物（下に付いたままの欄）は、この余白の分だけ外へ出す */}
        <div
          ref={body}
          className="flex min-h-0 flex-col gap-6 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-7"
        >
          {children}
        </div>
      </div>
    </dialog>
  );
}

/**
 * ダイアログのいちばん上に置く、絵と一言。これから何をするのか（何が起きるのか）を、言葉より先に絵で見せる。
 * `tone` が `danger` の時は、削除の確かめ（うすい赤の地）。
 * `action` は、一言の右に置くボタン（同じ事を、別のやり方でする時。ホームの配置の「配置の案を作る」）。
 * スマホでは、一言の下の段に回る。
 */
export function DialogLead({
  picture,
  tone = "plain",
  action,
  children,
}: {
  picture: ReactNode;
  tone?: "plain" | "danger";
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex items-center gap-4 rounded-lg p-3 pr-5 sm:gap-5",
        action ? "flex-wrap sm:flex-nowrap" : null,
        // クライアント: 塗らない。細い線の枠に、絵の升と、言葉の升（削除の確かめは、うすい赤のまま）
        "client:items-stretch client:gap-0 client:rounded-none client:border client:p-0",
        tone === "danger"
          ? "bg-danger-wash client:border-danger/45"
          : "bg-well client:border-line client:bg-transparent",
      )}
    >
      <span className="flex shrink-0 animate-pop items-center justify-center rounded-md bg-surface p-2.5 [animation-delay:120ms] client:animate-none client:rounded-none client:border-inherit client:border-r client:bg-transparent client:p-3">
        <span className="flex animate-hop [animation-delay:420ms]">{picture}</span>
      </span>
      <div
        className={cx(
          "min-w-0 text-ink-soft md:text-lg md:leading-relaxed client:flex-1 client:self-center client:px-4 client:py-3 client:md:text-base",
          action ? "flex-1" : null,
        )}
      >
        {children}
      </div>
      {action && (
        // クライアント: スマホでは、下の段（上に細い線）。広い画面では、右の升（左に細い線）
        <div className="flex shrink-0 basis-full items-center sm:basis-auto client:border-inherit client:border-t client:px-4 client:py-3 client:sm:border-t-0 client:sm:border-l">
          {action}
        </div>
      )}
    </div>
  );
}

/** ダイアログの下に並べるボタンの列。スマホでは縦に積み（幅いっぱい）、主なボタンを上にする。 */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 pt-2 sm:flex-row-reverse sm:gap-4">{children}</div>;
}

/**
 * ダイアログの中の、道具の段。左に、いまの数や、していること（`lead`。`note` は、その後ろの小さな 1 言）。右に、ボタン。
 * 入りきらない時は、ボタンが下の段に回る。`live` は、変わるたびに読み上げる時。
 */
export function DialogBar({
  lead,
  note,
  live = false,
  children,
}: {
  lead: ReactNode;
  note?: ReactNode;
  live?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <p className="font-display font-extrabold" aria-live={live ? "polite" : undefined}>
        {lead}
        {note && <span className="pl-2 text-sm font-normal text-ink-soft">{note}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * ダイアログの中の、小さな添え書き（うすい字の 1〜2 行）。`status` は、いま起きたことを読み上げる所（空でも、高さを取っておく）。
 * `boxed` は、まだ何も無い所に置く、点線の枠（左に `icon`）。
 */
export function DialogNote({
  icon,
  boxed = false,
  status = false,
  children,
}: {
  icon?: ReactNode;
  boxed?: boolean;
  status?: boolean;
  children: ReactNode;
}) {
  return (
    <p
      role={status ? "status" : undefined}
      className={cx(
        "text-ink-soft",
        boxed
          ? "flex items-center gap-3 rounded-md border-[0.12rem] border-line border-dashed px-4 py-6 client:rounded-none client:border"
          : "text-sm md:text-base",
        status && "min-h-[1.6em]",
      )}
    >
      {icon}
      {children}
    </p>
  );
}

/** ダイアログの中で、ボタンや札を、横に並べる（入りきらなければ、次の段へ）。 */
export function DialogRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
