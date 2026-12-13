import {
  type ButtonHTMLAttributes,
  createContext,
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { Button } from "./Button";
import { useBackdropNudge } from "./backdrop-nudge";
import { InPanel, PANEL } from "./Card";
import { cx } from "./cx";
import { ChevronLeftIcon } from "./icons";

/**
 * クライアントの画面の枠。上に、行き先の帯（`header`。`TopBar`）。中身は、まん中の柱に置く（柱に線は引かない。
 * 地＝`html` のグラデーションを、塗りつぶさない）。画面の全体を、ふつうのページのように送る。
 * `page` が変わると（行き先を選び直すと）、中身が、すっと出直し、ページの頭から見せる（前の行き先で送った所を、持ち越さない）。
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
  // 中身が、送らずに替わった時に、透明なガラス（行き先の帯・ボタン）へ、後ろを撮り直すように知らせる
  const frame = useBackdropNudge<HTMLDivElement>();
  // 行き先が変わったら、ページの頭から（初めに出た時は、何もしない）
  const shown = useRef(page);
  useLayoutEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    window.scrollTo(0, 0);
  }, [page]);
  return (
    <div
      ref={frame}
      // スマホでは、行き先が下に付くので、上の、端末の切り欠きの分は、ここで空ける（広い画面では、上の帯が空ける）
      className="flex min-h-dvh flex-col pt-[calc(var(--alert-space,0px)+env(safe-area-inset-top))] md:pt-[var(--alert-space,0px)]"
    >
      {header}
      <main className="mx-auto flex w-full max-w-[76rem] flex-1 flex-col pb-6 md:pb-10">
        {notice && <div className={cx("pt-4 empty:hidden", GUTTER)}>{notice}</div>}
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
 * 面を上から下へ区切る段（頭・帯・段・升の並び・下の帯）の、左右の余白。キオスクでは、画面の枠（`AppShell`）が、もう左右に余白を
 * 取っているので、重ねない（一覧の面と、見出しの字が、同じ縦の線にそろう）。段と段の間は、線を引かず、余白で分ける。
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

/** 升の並び（`PageGrid`）の中か。中の段（`PageSection`）は、左右と上下の余白を、並びに任せる。 */
const InGrid = createContext(false);

/**
 * 面の頭。大きな見出し（iOS の Large Title: 左寄せ・太字）と、右に、その面の操作（`action`）。
 * `back` は、1 つ上の面へ戻る道（見出しの上の、丸いガラスの小さなボタン。印と言葉。部屋の面の「‹ 部屋」）。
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
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-3 md:pb-4",
        back ? "pt-3 md:pt-6" : "pt-8 md:pt-12",
        // キオスクの枠（`AppShell`）には、上の帯が無い（枠が、上に余白を取っている）。`WebFrame` には帯があるので、空ける
        !inFrame && "kiosk:pt-0",
        useBandGutter(),
      )}
    >
      <div className="flex min-w-0 flex-col items-start gap-1">
        {back && (
          <Button
            variant="quiet"
            onClick={back.onClick}
            aria-label={back["aria-label"]}
            // 印の分だけ、左を詰める（丸薬の中で、印と言葉が、まん中に見えるように）
            className="mb-1 pl-3! md:pl-4!"
          >
            <ChevronLeftIcon />
            {back.label}
          </Button>
        )}
        <h1
          id={id}
          // 文字サイズ「大」の狭い画面では、8 字の見出し（「つながっている人」）が 1 行に入るように、1 段小さくする
          className="max-w-full font-display text-3xl font-extrabold leading-tight md:text-4xl large-text:max-md:text-2xl"
        >
          {title}
        </h1>
        {note && <p className="text-base text-ink-soft md:text-lg">{note}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * 面の中の段（iOS の「設定」の、まとまり 1 つ）。見出し（`title`）は、面の外の左上に、小さめの、うすい字。その下に、中身
 * （一覧のまとまり＝`LineList` など）。`aside` は、見出しの右に置く小さな操作（`TextAction` の「変更」）。
 * `picture` は、その手前に置く小さな絵（部屋の画像）。`note` は、見出しのすぐ下の 1 行（管理の部屋の「呼べる」）。
 * 升の並び（`PageGrid`）の中に置くと、2 列に並ぶ。
 */
export function PageSection({
  title,
  note,
  aside,
  picture,
  children,
  className,
}: {
  title?: ReactNode;
  /** 見出しのすぐ下の、短い 1 行（そのまとまりの、いまの様子）。 */
  note?: ReactNode;
  /** 見出しの右に置く物。 */
  aside?: ReactNode;
  picture?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  const inGrid = useContext(InGrid);
  const gutter = useBandGutter();
  return (
    <section
      aria-labelledby={title ? headingId : undefined}
      className={cx(
        "flex min-w-0 flex-col gap-2",
        !inGrid && cx("py-3 md:py-4", gutter),
        className,
      )}
    >
      {title && (
        // 見出しの左は、一覧の行の字の始まりに揃える。操作が入らなければ、次の段へ回る
        <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2 pl-4 md:pl-5">
          <div className="mr-auto flex min-w-0 flex-col">
            <h2
              id={headingId}
              className="font-bold font-display text-base text-ink-soft leading-snug md:text-lg kiosk:text-xl"
            >
              {title}
            </h2>
            {note}
          </div>
          {picture}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * 字だけの、静かな押す所（段の見出しの右の「変更」など、脇の操作）。ガラスにはしない（iOS の、字だけのボタン）。
 * 字は、骨組みの色。押す所の高さは、ボタンと同じ（3rem。キオスクは 4rem）。
 */
export function TextAction({
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex min-h-touch shrink-0 items-center whitespace-nowrap rounded-full px-3 font-bold font-display text-base text-frame-ink hover:underline active:opacity-60 disabled:opacity-40 md:text-lg kiosk:min-h-touch-lg kiosk:text-xl",
        className,
      )}
      {...rest}
    />
  );
}

/** 並べたボタン（面の頭の操作・段の見出しの右）。入らなければ、次の段へ回る。狭い画面では、幅いっぱいの段になる。 */
export function PageActions({ children }: { children: ReactNode }) {
  return <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">{children}</div>;
}

/**
 * 大きな 1 つの物（カメラの映像）を置く所。幅は、16:9 の物が、見えている高さに入る所まで（それより狭い画面では、幅いっぱい）。
 * 物と、その下の細い帯が、1 つの丸い面になる（物は、面の角に合わせて切る）。帯の左に、その物の道具（`tools`。小さなボタン）、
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
      <div className={cx("flex flex-col", PANEL)}>
        {/* 物だけを、面の角に合わせて切る（面ごと切ると、下の帯のガラスのボタンの縁まで切れる） */}
        <div className="overflow-hidden rounded-t-card last:rounded-b-card">{children}</div>
        {(tools || note) && (
          <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 md:px-4">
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
 * 大きな 1 つの物（`PageStage`。カメラの映像）を置く段。ふだんは、ふつうの段（`PageSection` と同じ余白）。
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
        "flex flex-col gap-4",
        wide
          ? // キオスクの枠（`AppShell`）は、もう上下に余白を取っているので、重ねない
            "py-4 kiosk:py-0"
          : "py-4 md:py-6",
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
 * 丸い面 1 つ。面が長くて送る時は、広い画面（lg から）では、見えている所の下の端に、浮いて付いたまま（下を、行が流れる）。
 * 縦に置いたタブレット（幅が足りない）と、文字サイズ「大」では、帯が 2 段になって行を隠すので、付けたままにしない。
 * ガラスにはしない（中に、ガラスのボタンを置くので。ガラスの上に、ガラスを重ねない）。
 */
export function PageFoot({ children, aside }: { children?: ReactNode; aside?: ReactNode }) {
  return (
    <div
      className={cx(
        "relative z-10 py-2 lg:sticky lg:bottom-0 large-text:relative!",
        useBandGutter(),
      )}
    >
      <div className={cx("flex flex-wrap items-center gap-x-6 gap-y-3 p-3 md:p-4", PANEL)}>
        {children}
        {aside && <div className="ml-auto min-w-0">{aside}</div>}
      </div>
    </div>
  );
}

/** 両方の側が使う面（部屋・人）を、柱の中に置く時の余白。 */
export function PageBody({ children }: { children: ReactNode }) {
  return <div className={cx("flex flex-col gap-5 py-4 md:py-6", useBandGutter())}>{children}</div>;
}

/**
 * 知らせを並べる帯（出られなかった呼び出し・いまの通話など）。中身が何も無い時は、帯ごと出さない。
 */
export function PageBand({ children }: { children: ReactNode }) {
  return (
    <div className={cx("flex flex-col gap-4 py-3 empty:hidden md:py-4", useBandGutter())}>
      {children}
    </div>
  );
}

/**
 * 並び。広い画面では 2 列。間は余白。中に置くのは、段（`PageSection`。見出しが外の、まとまり）か、升（`PageCell`。丸い面）。
 */
export function PageGrid({ children }: { children: ReactNode }) {
  return (
    <div
      className={cx(
        "grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-6 py-3 md:gap-y-8 md:py-4 lg:grid-cols-[repeat(2,minmax(0,1fr))]",
        useBandGutter(),
      )}
    >
      <InGrid value>{children}</InGrid>
    </div>
  );
}

/**
 * 升 1 つ（丸い面に、見出しと中身。ウィジェットの形）。キオスクのホームの升・登録の番号の升。
 * `aside` は、見出しの右に置く小さな操作。`picture` は、その手前に置く小さな絵。
 * 中に置いた一覧（`LineList`）は、面を重ねず、行の線だけになる。
 * 一覧のまとまり（見出しが、面の外）は、これではなく `PageSection`。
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
    <section
      aria-labelledby={headingId}
      className={cx("flex flex-col gap-3 px-4 py-5 md:px-6 md:py-6", PANEL)}
    >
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
      <InPanel value>{children}</InPanel>
    </section>
  );
}

/**
 * 段（`PageSection`）の中身を載せる、丸い面（一覧でない物: 切り替えの並び・静かな 1 行）。一覧は、`LineList` が、自分で面になる。
 */
export function PageCard({ children }: { children: ReactNode }) {
  return (
    <div className={cx("flex flex-col gap-4 px-4 py-4 md:px-5", PANEL)}>
      <InPanel value>{children}</InPanel>
    </div>
  );
}

/** 段の中の、静かな 1 行（まだ何も無い時の言葉など）。 */
export function PageNote({ children }: { children: ReactNode }) {
  return <p className="text-base text-ink-soft md:text-lg">{children}</p>;
}

/**
 * 行き先の無い画面（ログインの画面・キオスクの登録の番号・入口の画面）の枠。上に `brand` だけ、下に道具（`bottom`。文字サイズなど）。線は引かない。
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
    <div className="flex min-h-dvh flex-col">
      <header className="pt-[env(safe-area-inset-top)]">
        <div className={cx("mx-auto flex h-bar w-full max-w-[76rem] items-center", GUTTER)}>
          {brand}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[76rem] flex-1 flex-col">
        <InFrame value>{children}</InFrame>
      </main>
      {bottom && (
        <footer className="pb-[env(safe-area-inset-bottom)]">
          <div
            // 文字サイズ「大」のスマホでは、入りきらない物を、下の段へ折り返す
            className={cx(
              "mx-auto flex min-h-bar w-full max-w-[76rem] flex-wrap items-center gap-x-4 gap-y-2 py-2",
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
 * スマホでは、絵は下に回る（押す所を、最初の 1 画面に入れる）。絵の升は、丸い面。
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
        <div aria-hidden="true" className={cx("flex pb-6 lg:py-10 lg:pl-0", GUTTER)}>
          <div className={cx("flex min-h-48 flex-1 items-center justify-center p-6", PANEL)}>
            {picture}
          </div>
        </div>
      )}
    </div>
  );
}
