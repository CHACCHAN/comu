// 部屋の面の、大きなカード（タブレット・カメラ）の枠と、いまの様子の大きな 1 言。
import { type ReactNode, useEffect, useRef } from "react";
import { CARD } from "../../ui/Card";
import { cx } from "../../ui/cx";
import { Swap } from "../../ui/motion";

/**
 * 端末 1 つの大きなカード。上に絵の窓、その下に名前・いまの様子（大きな 1 言）・押せない理由、いちばん下にボタン。
 * `wide`（部屋に端末が 1 つだけの時）は、広い画面で、絵を左、言葉とボタンを右に並べる。
 * 読み上げでは、名前がカードの名前、いまの様子がカードの説明になる。
 */
export function DeviceCard({
  nameId,
  statusId,
  name,
  well,
  status,
  note,
  actions,
  alert,
  wide = false,
}: {
  nameId: string;
  statusId: string;
  name: string;
  /** 絵の窓（`DeviceWell`）。 */
  well: ReactNode;
  /** いまの様子の大きな 1 言（`StatusWord`）。 */
  status: ReactNode;
  /** 押せない時の理由など、短い 1 行。 */
  note?: ReactNode;
  actions: ReactNode;
  /** 押した結果、うまくいかなかった知らせ（ボタンの下に出す）。 */
  alert?: ReactNode;
  wide?: boolean;
}) {
  return (
    <article
      aria-labelledby={nameId}
      aria-describedby={statusId}
      className={cx(
        CARD,
        "flex h-full flex-col p-3 md:p-4",
        wide && "lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-6",
      )}
    >
      {well}
      <div
        className={cx(
          "flex min-w-0 flex-1 flex-col px-1.5 pt-3 md:px-2 md:pt-4",
          wide && "lg:justify-center lg:py-4 lg:pr-4",
        )}
      >
        <h2
          id={nameId}
          className="break-words font-display text-xl font-extrabold leading-snug md:text-2xl"
        >
          {name}
        </h2>
        <p
          id={statusId}
          className="mt-1 flex min-h-[1.3em] flex-wrap items-center gap-x-3 gap-y-1 font-display text-2xl font-extrabold leading-tight md:text-3xl"
        >
          {status}
        </p>
        {/* 理由が無い時も、行は空けない（カードどうしのボタンの高さは、下にそろえる） */}
        {note && <p className="mt-1.5 text-lg leading-snug text-ink-soft md:text-xl">{note}</p>}
        <div
          className={cx(
            "mt-auto flex gap-3 pt-4 max-md:flex-col md:gap-4 md:pt-5",
            wide && "lg:mt-0 lg:pt-6",
          )}
        >
          {actions}
        </div>
        {alert && <CardAlert>{alert}</CardAlert>}
      </div>
    </article>
  );
}

/** 知らせが出たら、見える所まで送る（広い画面では、下の帯に隠れないだけ余白を取る）。 */
function CardAlert({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <div ref={ref} className="scroll-mb-4 pt-3 md:scroll-mb-32">
      {children}
    </div>
  );
}

/** 様子の言葉の左の灯り。`lit` は点いている（呼べる・映せる）、`off` は輪だけ（つながらない）、`dim` は分からない。 */
export function StatusLamp({
  state,
  breathe = false,
}: {
  state: "lit" | "off" | "dim";
  /** 光の輪が、息をするように、ふくらんで消える。その面でいちばん見てほしい灯り 1 つだけに付ける。 */
  breathe?: boolean;
}) {
  return (
    <span aria-hidden="true" className="relative inline-flex size-[0.62em] shrink-0">
      {state === "lit" && breathe && (
        <span className="absolute inset-0 animate-breathe rounded-full bg-lamp" />
      )}
      <span
        className={cx(
          "relative block size-full rounded-full",
          state === "lit"
            ? "bg-lamp ring-[0.16em] ring-lamp/25"
            : state === "off"
              ? "border-[0.14em] border-current text-ink-soft"
              : "bg-current opacity-25",
        )}
      />
    </span>
  );
}

/** 様子の札（通話中・この端末）。`lamp` は灯りの色（通話中・呼び出し中・放送中）、`plate` は表札の色（この端末）。 */
export function StatusChip({
  tone,
  icon,
  children,
}: {
  tone: "lamp" | "plate";
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-[0.3em] rounded-sm py-[0.12em] pr-[0.5em] pl-[0.4em]",
        tone === "lamp" ? "bg-lamp text-on-lamp" : "bg-plate text-on-plate",
      )}
    >
      <span className="flex shrink-0 [&>svg]:size-[0.8em]">{icon}</span>
      {children}
    </span>
  );
}

/**
 * 様子の大きな 1 言。`id` が変わると、新しい言葉が、すぐに下から短く出る（言葉は、動きを待たずに変わる）。
 * `after` は、言葉の後ろに小さく添える物（「18:40 から」）。
 */
export function StatusWord({
  id,
  after,
  children,
}: {
  id: string;
  after?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Swap id={id} className="inline-flex flex-wrap items-center gap-x-[0.35em] gap-y-1">
      {children}
      {after && (
        <span className="font-sans text-lg font-bold text-ink-soft md:text-xl">{after}</span>
      )}
    </Swap>
  );
}

/** 様子の言葉の後ろに添える、小さな札（カメラの「首振り」）。 */
export function SmallChip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-sm border-[0.09rem] border-line-strong bg-surface py-0.5 pr-3 pl-2 font-display text-lg font-extrabold text-ink md:text-xl">
      <span className="flex shrink-0 [&>svg]:size-5 md:[&>svg]:size-6">{icon}</span>
      {children}
    </span>
  );
}
