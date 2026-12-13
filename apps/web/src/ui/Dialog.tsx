import { usePresence } from "motion/react";
import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { GlassDialog, GlassDialogContent, GlassDialogTitle } from "../liquid-glass/glass-dialog";
import { Button } from "./Button";
import { PANEL } from "./Card";
import { cx } from "./cx";
import { CloseIcon } from "./icons";
import { OnPane } from "./on-pane";
import { useThemeColor } from "./theme-color";

type Props = {
  title: string;
  /**
   * `danger` は、削除を確かめる時だけ。短い確かめの板（iOS の alert）になる: どの幅でも、まん中の狭い板。
   * 中の `DialogActions` は、押す所を、横に 2 つ並べる（やめるが先、する方が後）。
   */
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

/** 閉じる動きを待つ、いちばん長い時間（ライブラリの閉じる動きは 150ms）。 */
const CLOSE_MS = 400;

/** 下に付いたままの段（`DialogFooter`）を置く所。板の中の、送れる中身の下にある。 */
const FooterSlot = createContext<HTMLElement | null>(null);

/** 板の形。`alert` は、短い確かめ（まん中の狭い板）。`sheet` は、入力や一覧のある板。 */
const Kind = createContext<"alert" | "sheet">("sheet");

/**
 * 板の幅と置き場（`!` は、ライブラリの幅＝28rem と、まん中に置く余白より強く効かせるため）。
 * `sheet` は、スマホ（`md` より狭い）では、下に寄せた、浮かぶ板（iOS 26 のシート。端から 0.5rem 離す）。広い画面では、まん中。
 * `alert` は、どの幅でも、まん中。
 */
const SHEET =
  "max-md:mt-auto! max-md:mb-[max(0.5rem,env(safe-area-inset-bottom))]! max-md:w-[calc(100%-1rem)]! max-md:max-h-[calc(100dvh-3rem)]! md:max-h-[calc(100dvh-3rem)]!";
const PLACE = {
  // 壁のタブレットは、字と押す所が大きいので、板も少し広い
  md: cx(SHEET, "md:w-[min(36rem,calc(100%-3rem))]! kiosk:md:w-[min(40rem,calc(100%-3rem))]!"),
  wide: cx(SHEET, "md:w-[min(64rem,calc(100%-3rem))]!"),
  alert: "w-[min(24rem,calc(100%-2rem))]! max-h-[calc(100dvh-2rem)]!",
};

/**
 * 前に出て、後ろを押せなくする画面。形は、Liquid Glass UI のダイアログ（`src/liquid-glass/glass-dialog.tsx`）:
 * くもったガラスの板が、少し行きすぎてから収まり、後ろの画面は暗くなって待つ。板の色は、地の色（中の面＝白が、板の上で見える。
 * iOS の、まとまりの並ぶシートと同じ）。
 * 働き（いちばん上の層・後ろを押せなくする・フォーカスを閉じ込める・Esc・外側を押す）は、UI SDK の dialog。
 *
 * 板そのものは送らない（ガラスは、板の縁の少し外まで描かれる）。中は 3 段:
 * 見出し（動かない。右に、丸い「閉じる」）・中身（ここだけ送れる）・下に付いたままの段（`DialogFooter` が、ここへ出る）。
 * 親が出している間だけ開く。親が `<Presence>`（src/ui/motion.tsx）で包んでいれば、閉じる動きが終わってから消える。
 */
export function Dialog({
  title,
  tone = "band",
  size = "md",
  away = false,
  onClose,
  children,
}: Props) {
  const body = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [present, safeToRemove] = usePresence();
  /** 1 度は、最初に入れる欄へ行ったか（引っ込めて、また出した時は、行かない）。 */
  const focused = useRef(false);
  const alert = tone === "danger";
  const open = present && !away;
  // 板のガラスに混ぜる色（地の色。明るい時はクリーム、暗い時はこげ茶）
  const ground = useThemeColor("ground");
  const well = useThemeColor("well");
  const optics = useMemo(() => ({ tintColor: ground, dark: { tintColor: ground } }), [ground]);

  // 最初に入れる欄がある時は、そこから始める（`data-autofocus` を付けた欄）。無ければ、UI SDK が決めた所のまま
  useEffect(() => {
    if (!open || focused.current) return;
    focused.current = true;
    body.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [open]);

  // 親が消したのに、閉じる動きの終わりが知らされない時（動きを減らす設定など）も、少し待って、必ず消える
  useEffect(() => {
    if (present) return;
    const timer = setTimeout(() => safeToRemove?.(), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [present, safeToRemove]);

  // 見出しが変わった時（同じダイアログの中で、次の手順へ進んだ・戻った時）は、中身を、頭から見せる
  // biome-ignore lint/correctness/useExhaustiveDependencies: 見出しが変わるたびに、送った所を戻す
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [title]);

  return (
    <GlassDialog
      open={open}
      // 置いた所（画面の木の中）ではなく、body の直下に出す。いちばん上の層に出るので、どこに置いても切れないが、
      // 親が inert・見えない時にも巻き込まれないように（置いた所の親に、左右されない）
      container={document.body}
      onOpenChange={(next: boolean) => {
        // 開け閉めは親が決める（ここでは、閉じたいと伝えるだけ）。引っ込めている間の「閉じた」は、伝えない
        if (!next && present && !away) onClose();
      }}
      // 親が消したら、閉じる動きが終わるのを待ってから、本当に消える
      onOpenChangeComplete={(now: boolean) => {
        if (!now && !present) safeToRemove?.();
      }}
    >
      <GlassDialogContent
        // 引っ込めている間も、中身と、入れかけの値は、そのまま持っておく
        keepMounted
        // 中身が長いので、後ろの字が透けて読みにくくならないように、ライブラリの値（0.6）より濃く覆う
        tint={0.9}
        dim={0.42}
        optics={optics}
        className={cx(
          // 下の余白は、ほとんどを、送れる中身の側が持つ（板は、スクロールの棒が、角の丸みにかからない分だけ）
          "gap-2! px-4! pt-4! pb-2! text-base! text-ink md:px-6! md:pt-5!",
          PLACE[alert ? "alert" : size],
        )}
      >
        <OnPane value={true}>
          {/* 板の中の透明なガラス（「やめる」「閉じる」）の色は、くぼみの色（板の地の上でも、中の白い面の上でも、形が見える） */}
          <div className="contents" style={{ "--glass-tint": well } as CSSProperties}>
            <PaneHead title={title} alert={alert} onClose={onClose} />
            {/* 見出しは動かさず、中身だけを送る。左右は、板の余白の所まで広げる（スクロールの棒が、中身にかからない） */}
            <div
              ref={body}
              className={cx(
                // 下の余白は、いちばん下のガラスの影が、切れないように（大きな升＝効果音の影は、1.5rem ほど落ちる）
                "-mx-2.5 flex min-h-0 flex-col overflow-y-auto overscroll-contain px-2.5 pt-1 pb-6 md:-mx-4 md:px-4 md:pb-7",
                alert ? "gap-4" : "gap-6",
              )}
            >
              <Kind value={alert ? "alert" : "sheet"}>
                <FooterSlot value={slot}>{children}</FooterSlot>
              </Kind>
            </div>
            {/* 下に付いたままの段。`DialogFooter` が、ここへ中身を出す。出ていない間は、場所を取らない */}
            {/* 中身の下の余白に、少し重ねる（中身と段の間が、開きすぎない） */}
            <div ref={setSlot} className="-mt-2 shrink-0 pb-1 empty:hidden md:pb-2" />
          </div>
        </OnPane>
      </GlassDialogContent>
    </GlassDialog>
  );
}

/** 板の見出しの段（動かない）: 左に見出し、右に、丸い「閉じる」。 */
function PaneHead({
  title,
  alert,
  onClose,
}: {
  title: string;
  alert: boolean;
  onClose: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 pl-2">
      <GlassDialogTitle className="min-w-0 text-balance! font-display text-xl! leading-snug! font-bold! md:text-2xl! md:leading-snug! client:md:text-xl!">
        {title}
      </GlassDialogTitle>
      {/* 丸い「閉じる」。スマホと、短い確かめの板では、印だけを見せる（読み上げの名前は、どの幅でも「閉じる」） */}
      <Button
        variant="quiet"
        onClick={onClose}
        className={cx(
          "shrink-0",
          alert ? "w-touch! px-0! md:w-touch-lg!" : "max-md:w-touch! max-md:px-0! md:px-5!",
        )}
      >
        <CloseIcon />
        <span className={alert ? "sr-only" : "max-md:sr-only"}>閉じる</span>
      </Button>
    </div>
  );
}

/**
 * ダイアログの下に、付いたままの段。中身が長くて送る時も、「始める」などは、いつも見えている。
 * `Dialog` の中身（か、その中の `<form>`）のどこに置いても、板の下の段（送れる中身の外）に出る。
 * `<form>` の中に置いた時は、段の中の送信のボタンを、その form につなぐ（Enter でも、押しても、送れる）。
 * 中に置くのは、主役のボタンと「やめる」まで（スマホで、画面の高さの 1/3 を超えないように）。
 */
export function DialogFooter({ children }: { children: ReactNode }) {
  const slot = useContext(FooterSlot);
  const anchor = useRef<HTMLSpanElement>(null);
  const row = useRef<HTMLDivElement>(null);

  // 段は、form の外（板の下）に出るので、送信のボタンを、置いた所の form に、名前（id）でつなぐ
  useLayoutEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form || !row.current) return;
    if (!form.id) form.id = `form-${Math.random().toString(36).slice(2)}`;
    for (const button of row.current.querySelectorAll("button[type=submit]")) {
      button.setAttribute("form", form.id);
    }
  });

  return (
    <>
      <span ref={anchor} hidden />
      {slot ? (
        createPortal(
          <div ref={row} className="pt-1">
            {children}
          </div>,
          slot,
        )
      ) : (
        <div ref={row}>{children}</div>
      )}
    </>
  );
}

/**
 * ダイアログのいちばん上に置く、絵と一言。これから何をするのか（何が起きるのか）を、言葉より先に絵で見せる。
 * 丸い面に、絵の窓と、言葉。`action` は、一言の右に置くボタン（同じ事を、別のやり方でする時。ホームの配置の「配置の案を作る」）。
 * スマホ（`sm` より狭い）では、縦に積む（絵の窓が上、言葉が下、ボタンがその下。言葉を、細い列に押し込めない）。
 * 短い確かめの板（`Dialog` の `tone="danger"`）の中では、面も絵も出さず、見出しの下の、うすい字の 1〜2 行になる（iOS の alert の、言葉）。
 * `tone` は、前の形の名残（削除の確かめに付ける）。見た目は、板の形で決まる。
 */
export function DialogLead({
  picture,
  action,
  children,
}: {
  picture: ReactNode;
  tone?: "plain" | "danger";
  action?: ReactNode;
  children: ReactNode;
}) {
  const kind = useContext(Kind);
  if (kind === "alert") {
    return <div className="px-2 text-ink-soft leading-relaxed">{children}</div>;
  }
  return (
    <div
      className={cx(
        PANEL,
        "flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-3 sm:pr-5 md:gap-5",
      )}
    >
      <span className="flex shrink-0 items-center justify-center rounded-inset bg-well p-2.5">
        {picture}
      </span>
      <div
        className={cx(
          "min-w-0 text-ink-soft md:text-lg md:leading-relaxed client:md:text-base",
          action ? "flex-1" : null,
        )}
      >
        {children}
      </div>
      {action && <div className="flex shrink-0 items-center">{action}</div>}
    </div>
  );
}

/**
 * ダイアログの下に並べるボタンの列。書く順は、主なボタンが先、「やめる」が後。
 * 入力や一覧のある板: スマホでは縦に積み（幅いっぱい。主なボタンを上）、広い画面では、右に寄せて横に並べる（主なボタンが右の端）。
 * 短い確かめの板（`tone="danger"`）: どの幅でも、横に 2 つ、同じ幅で並べる（「やめる」が左、する方が右。iOS の alert）。
 * 言葉が長くて、半分に入らない時だけ、縦に積む。
 */
export function DialogActions({ children }: { children: ReactNode }) {
  const kind = useContext(Kind);
  return (
    <div
      className={
        kind === "alert"
          ? "flex flex-row-reverse flex-wrap gap-3 pt-1 *:grow *:basis-[calc(50%-0.375rem)]"
          : "flex flex-col gap-3 pt-2 sm:flex-row-reverse sm:gap-4"
      }
    >
      {children}
    </div>
  );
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
      <p className="font-bold" aria-live={live ? "polite" : undefined}>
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
          ? "flex items-center gap-3 rounded-card border border-line-strong border-dashed px-4 py-6"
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
