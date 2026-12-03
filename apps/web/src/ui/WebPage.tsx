import { createContext, type ReactNode, useContext, useId } from "react";
import { cx } from "./cx";
import { ChevronLeftIcon } from "./icons";

/**
 * クライアント（ふつうの Web の形）の画面の枠。上に、行き先の帯（`header`。`TopBar`）。中身は、まん中の柱に置き、
 * 柱の左右に、細い線を引く（広い画面）。画面の全体を、ふつうのページのように送る。
 * `page` が変わると（行き先を選び直すと）、中身が、すっと出直す。
 * `notice` は、どの行き先でも、帯のすぐ下に出す知らせ（サーバーとつながっていない時）。中身が無ければ、段ごと出さない。
 */
export function WebShell({
  header,
  notice,
  page,
  children,
}: {
  header: ReactNode;
  notice?: ReactNode;
  /** いまの行き先を表す文字。変わると、中身が出直す。 */
  page: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-ground pt-[var(--alert-space,0px)]">
      {header}
      <main className="mx-auto flex w-full max-w-[76rem] flex-1 flex-col border-line min-[76rem]:border-x">
        {notice && (
          <div className={cx("border-line border-b py-4 empty:hidden", GUTTER)}>{notice}</div>
        )}
        <div key={page} className="flex flex-1 animate-fade flex-col">
          {children}
        </div>
      </main>
    </div>
  );
}

/** 面の左右の余白（柱の中）。 */
const GUTTER = "px-4 md:px-10";

/**
 * 面を上から下へ区切る段（頭・帯・段・下の帯）の、左右の余白。キオスクでは、画面の枠（`AppShell`）が、もう左右に余白を
 * 取っているので、重ねない（段の線と、一覧の枠と、見出しの字が、同じ縦の線にそろう）。升（`PageCell`）の中は、どちらも `GUTTER`。
 */
const BAND_GUTTER = cx(GUTTER, "kiosk:px-0");

/**
 * `WebFrame` の中か（ログイン・登録の番号・入口の画面）。その枠は、左右にも上にも余白を取らない（上には帯がある）ので、
 * キオスクの側でも、段は、クライアントと同じに、自分で余白を取る。
 */
const InFrame = createContext(false);

/** 段の左右の余白（`AppShell` の中のキオスクだけ 0）。 */
function useBandGutter(): string {
  return useContext(InFrame) ? GUTTER : BAND_GUTTER;
}

/**
 * 面の頭。大きな見出しと、右に、その面の操作（`action`）。下に、細い線。
 * `back` は、1 つ上の面へ戻る、字だけの小さな戻り道（見出しの上。部屋の面の「部屋」）。
 */
export function PageHead({
  id,
  title,
  note,
  action,
  back,
}: {
  id?: string;
  title: ReactNode;
  /** 見出しの下の、短い 1 行。 */
  note?: ReactNode;
  action?: ReactNode;
  back?: { label: string; "aria-label"?: string; onClick: () => void };
}) {
  const inFrame = useContext(InFrame);
  return (
    <div
      className={cx(
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-line border-b pb-6 md:pb-8",
        back ? "pt-2 md:pt-6" : "pt-8 md:pt-14",
        // キオスクの枠（`AppShell`）には、上の帯が無い（枠が、上に余白を取っている）。`WebFrame` には帯があるので、空ける
        !inFrame && "kiosk:pt-0",
        useBandGutter(),
      )}
    >
      <div className="flex min-w-0 flex-col items-start gap-1">
        {back && (
          <button
            type="button"
            onClick={back.onClick}
            aria-label={back["aria-label"]}
            // 枠の無い、字だけの戻り道（見出しの上で、ボタンと張り合わない）。押す所は 48px（キオスクは 4rem）
            className="pressable -ml-1 inline-flex min-h-touch items-center gap-1 pr-3 font-bold font-display text-base text-ink-soft hover:text-ink md:text-lg kiosk:min-h-touch-lg kiosk:text-xl"
          >
            <ChevronLeftIcon className="size-5 shrink-0 kiosk:size-6" />
            {back.label}
          </button>
        )}
        <h1
          id={id}
          // 文字サイズ「大」の狭い画面では、8 字の見出し（「つながっている人」）が 1 行に入るように、1 段小さくする
          className="max-w-full font-display text-3xl font-bold leading-tight md:text-4xl large-text:max-md:text-2xl"
        >
          {title}
        </h1>
        {note && <p className="text-base text-ink-soft md:text-lg">{note}</p>}
      </div>
      {action}
    </div>
  );
}

/** 面の中の段。見出し（`title`）と中身。段の下に、細い線。 */
export function PageSection({
  title,
  aside,
  children,
  className,
}: {
  title?: ReactNode;
  /** 見出しの右に置く物。 */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={title ? headingId : undefined}
      className={cx(
        "flex flex-col gap-4 border-line border-b py-6 md:gap-5 md:py-10",
        useBandGutter(),
        className,
      )}
    >
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={headingId} className="font-display text-xl font-bold leading-snug md:text-2xl">
            {title}
          </h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** 並べたボタン（面の頭の操作・段の見出しの右）。入らなければ、次の段へ回る。狭い画面では、幅いっぱいの段になる。 */
export function PageActions({ children }: { children: ReactNode }) {
  return <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">{children}</div>;
}

/**
 * 大きな 1 つの物（カメラの映像）を置く所。幅は、16:9 の物が、見えている高さに入る所まで（それより狭い画面では、幅いっぱい）。
 * 物と、その下の細い帯が、細い線の 1 つの枠になる。帯の左に、その物の道具（`tools`。小さなボタン）、
 * 右に、静かな 1 言（`note`）。`notice` は、枠の下に出す知らせ（うまくいかなかった訳）。
 */
export function PageStage({
  children,
  tools,
  note,
  notice,
  wide = false,
}: {
  children: ReactNode;
  tools?: ReactNode;
  note?: ReactNode;
  notice?: ReactNode;
  /** 広げた段（`PageStageSection` の `wide`）の中。面の頭が無い分、見えている高さを、ほぼ使い切る大きさにする。 */
  wide?: boolean;
}) {
  return (
    <div
      className={cx(
        "flex w-full flex-col gap-4",
        wide
          ? // 引く高さは、上の帯（キオスクは無い）・上下の余白・「元の大きさに戻す」の段・下の細い帯・地震の帯の分
            "max-w-[max(20rem,calc((100dvh_-_var(--alert-space,0px)_-_13.5rem)*16/9))]"
          : // 引く高さは、上の帯・面の頭・段の余白・下の細い帯の分（キオスクは、上の帯が無いが、字と押す所が大きい）
            "max-w-[max(20rem,calc((100dvh_-_20rem)*16/9))] kiosk:max-w-[max(20rem,calc((100dvh_-_24rem)*16/9))]",
      )}
    >
      <div className="flex flex-col border border-line bg-surface">
        {children}
        {(tools || note) && (
          <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-line border-t px-2 py-2 md:px-3">
            {tools}
            {note && <p className="ml-auto px-2 text-sm text-ink-soft md:text-base">{note}</p>}
          </div>
        )}
      </div>
      {notice}
    </div>
  );
}

/**
 * 大きな 1 つの物（`PageStage`。カメラの映像）を置く段。ふだんは、ふつうの段（`PageSection` と同じ余白と、下の細い線）。
 * `wide` の時は、見えている広さいっぱいに広げた面になる（ホームの、広げた升と同じ考え。行き先の帯・レールは、そのまま）:
 * 上に、元の大きさへ戻る段（`back`。ボタン 1 つ）、下に、その物（`PageStage wide`）。面の頭（`PageHead`）は、置く側が外す。
 * 広げても戻しても、中の物は作り直さない（映像を、つなぎ直さない）。読み上げの名前は、広げている間だけ `label`。
 */
export function PageStageSection({
  wide = false,
  label,
  back,
  children,
}: {
  wide?: boolean;
  label: string;
  back: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={wide ? label : undefined}
      className={cx(
        "flex flex-col gap-4 border-line",
        wide
          ? // キオスクの枠（`AppShell`）は、もう上下に余白を取っているので、重ねない
            "py-4 kiosk:py-0"
          : "border-b py-6 md:gap-5 md:py-10",
        useBandGutter(),
      )}
    >
      {wide && <div className="flex shrink-0">{back}</div>}
      {children}
    </section>
  );
}

/**
 * 面の終わりの帯（キオスクの部屋の面の「放送・まとめて呼ぶ」と、いまの様子の札）。左に `children`、右に `aside`。
 * 前の段のすぐ下に続き、上と下に細い線（上の線は、前の段の線と重ねる）。面が長くて送る時は、広い画面（lg から）では、
 * 見えている所の下の端に付いたまま（下の余白の所も、地の色でふさぐ）。縦に置いたタブレット（幅が足りない）と、
 * 文字サイズ「大」では、帯が 2 段になって行を隠すので、付けたままにしない。
 */
export function PageFoot({ children, aside }: { children?: ReactNode; aside?: ReactNode }) {
  return (
    <div
      className={cx(
        "relative z-10 -mt-px flex flex-wrap items-center gap-x-6 gap-y-3 border-line border-y bg-ground py-4 md:py-5",
        "lg:sticky lg:bottom-0 large-text:relative! after:absolute after:inset-x-0 after:top-[calc(100%_+_1px)] after:h-6 after:bg-ground",
        useBandGutter(),
      )}
    >
      {children}
      {aside && <div className="ml-auto min-w-0">{aside}</div>}
    </div>
  );
}

/** 両方の側が使う面（部屋・人）を、柱の中に置く時の余白。 */
export function PageBody({ children }: { children: ReactNode }) {
  return <div className={cx("flex flex-col gap-5 py-6 md:py-10", useBandGutter())}>{children}</div>;
}

/**
 * 段の中の、区切られた帯（知らせ・いまの通話など）。中身が何も無い時は、帯ごと出さない。
 */
export function PageBand({ children }: { children: ReactNode }) {
  return (
    <div
      className={cx(
        "flex flex-col gap-4 border-line border-b py-6 empty:hidden md:py-8",
        useBandGutter(),
      )}
    >
      {children}
    </div>
  );
}

/** 升の並び。広い画面では 2 列。升と升の間は、細い線。 */
export function PageGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid border-line border-b lg:grid-cols-2 [&>*]:border-line [&>*+*]:border-t lg:[&>*:nth-child(2)]:border-t-0 lg:[&>*:nth-child(odd)]:border-r">
      {children}
    </div>
  );
}

/**
 * 升 1 つ（`PageGrid` の中）。見出しと中身。`aside` は、見出しの右に置く小さな操作（「変更」）。
 * `picture` は、その手前に置く小さな絵（部屋の画像）。
 */
export function PageCell({
  title,
  aside,
  picture,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  picture?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-3 py-6 md:py-8", GUTTER)}>
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className="min-w-0 font-display text-xl font-bold leading-snug md:text-2xl"
        >
          {title}
        </h2>
        {(picture || aside) && (
          <div className="flex shrink-0 items-center gap-3">
            {picture}
            {aside}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

/** 段の中の、静かな 1 行（まだ何も無い時の言葉など）。 */
export function PageNote({ children }: { children: ReactNode }) {
  return <p className="text-base text-ink-soft md:text-lg">{children}</p>;
}

/**
 * 行き先の無い画面（ログインの画面・キオスクの登録の番号・入口の画面）の枠。上の帯に `brand` だけ、下の帯に道具（`bottom`。文字サイズなど）。
 * 中身は、`WebShell` と同じ、まん中の柱。中の段（`PageHead` など）は、キオスクの側でも、自分で余白を取る（`InFrame`）。
 */
export function WebFrame({
  brand,
  bottom,
  children,
}: {
  brand: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-ground">
      <header className="sticky top-0 z-20 border-line border-b bg-ground pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-bar w-full max-w-[76rem] items-stretch border-line min-[76rem]:border-x">
          <div className="flex shrink-0 items-center border-line border-r px-3 md:px-6">
            {brand}
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[76rem] flex-1 flex-col border-line min-[76rem]:border-x">
        <InFrame value>{children}</InFrame>
      </main>
      {bottom && (
        <footer className="border-line border-t pb-[env(safe-area-inset-bottom)]">
          <div
            className={cx(
              "mx-auto flex min-h-bar w-full max-w-[76rem] items-center border-line py-2 min-[76rem]:border-x",
              GUTTER,
            )}
          >
            {bottom}
          </div>
        </footer>
      )}
    </div>
  );
}

/**
 * 画面の顔（ログインの画面）。大きな見出し・短い 1 行・押す所（`actions`）。広い画面では、右に絵（`picture`）の升。
 * スマホでは、絵は下に回る（押す所を、最初の 1 画面に入れる）。
 */
export function PageHero({
  title,
  note,
  notice,
  actions,
  picture,
}: {
  title: ReactNode;
  note?: ReactNode;
  /** 見出しの下の知らせ（失敗の訳など）。 */
  notice?: ReactNode;
  actions: ReactNode;
  picture?: ReactNode;
}) {
  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className={cx("flex flex-col justify-center gap-5 py-10 md:gap-7 md:py-16", GUTTER)}>
        <h1 className="font-display text-3xl font-bold leading-tight md:text-5xl md:leading-[1.15]">
          {title}
        </h1>
        {note && <p className="max-w-[28em] text-base text-ink-soft md:text-xl">{note}</p>}
        {notice}
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
      </div>
      {picture && (
        <div
          aria-hidden="true"
          className="flex min-h-48 items-center justify-center border-line border-t bg-ground-deep p-6 lg:border-t-0 lg:border-l"
        >
          {picture}
        </div>
      )}
    </div>
  );
}
