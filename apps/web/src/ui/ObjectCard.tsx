import { type ReactNode, useEffect, useRef } from "react";
import { CARD, WARM_WELL } from "./Card";
import { cx } from "./cx";

/**
 * その場で操作する物（部屋の面のタブレット・カメラ、「人」の面の 1 人）の、1 つの形。
 *   スマホ     … 左に小さな絵の印、右に名前と、いまの様子の 1 言。その下に、押す所を横に並べる（1 画面に 3 つは見える）
 *   広い画面   … 上に絵の窓、下に名前・様子・押す所（`wide` は、絵を左、言葉と押す所を右）
 * 絵が、どの物も同じ時（人）は、`window={false}`。広い画面でも、絵は小さな印のままにする（同じ絵を、大きく並べない）。
 * 押せない時も、押す所は同じ所に置いたまま押せなくし、訳を `note` で言う。
 * 読み上げでは、名前がカードの名前、いまの様子がカードの説明になる。
 */
export function ObjectCard({
  nameId,
  statusId,
  name,
  picture,
  lit,
  overlay,
  status,
  note,
  actions,
  alert,
  wide = false,
  window = true,
}: {
  nameId: string;
  statusId: string;
  name: string;
  /** 絵。大きさは、窓の高さに対する割合で書く（`h-[60%] w-auto`）。窓の大きさは、この型が決める。 */
  picture: ReactNode;
  /** つながっている・映せる（窓が、あたたかい色になる）。 */
  lit: boolean;
  /** 絵の上に重ねる物（広い画面の窓にだけ出る）。 */
  overlay?: ReactNode;
  /** いまの様子の 1 言（`StatusWord`）。 */
  status: ReactNode;
  /** 押せない訳など、短い 1 行。 */
  note?: ReactNode;
  actions: ReactNode;
  /** 押した結果、うまくいかなかった知らせ。 */
  alert?: ReactNode;
  /** 広い画面で、絵を左、言葉と押す所を右に並べる（その面に、物が 1 つだけの時）。 */
  wide?: boolean;
  /** 広い画面で、絵を大きな窓にする（絵が、物ごとに違う時）。 */
  window?: boolean;
}) {
  const seen = useRef({ lit, changed: false });
  if (seen.current.lit !== lit) seen.current = { lit, changed: true };
  return (
    <article
      aria-labelledby={nameId}
      aria-describedby={statusId}
      className={cx(
        CARD,
        "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-3 md:p-4",
        window ? "md:flex md:h-full md:flex-col md:items-stretch md:gap-0" : "md:gap-4",
        window && wide && "lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-6",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "relative flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-md bg-well",
          window ? "md:h-56 md:w-full" : "md:size-24",
          window && wide && "lg:h-full lg:min-h-80",
        )}
      >
        <span
          className={cx(
            "absolute inset-0 transition-opacity duration-500",
            WARM_WELL,
            lit ? "opacity-100" : "opacity-0",
          )}
        />
        <span
          // 点くたびに、1 度だけ跳ねる（最初から点いている時は、動かさない）
          key={lit ? "lit" : "unlit"}
          className={cx(
            "relative flex size-full items-center justify-center transition-opacity duration-500",
            lit ? seen.current.changed && "animate-hop" : "opacity-60",
          )}
        >
          {picture}
        </span>
        {overlay && window && <span className="hidden md:contents">{overlay}</span>}
      </span>
      <div
        className={cx(
          "contents",
          window && "md:flex md:min-w-0 md:flex-1 md:flex-col md:px-2 md:pt-4",
          window && wide && "lg:justify-center lg:py-4 lg:pr-4",
        )}
      >
        <div className="min-w-0">
          <h2
            id={nameId}
            className="line-clamp-2 font-display text-lg font-extrabold leading-snug md:text-2xl"
          >
            {name}
          </h2>
          <p
            id={statusId}
            className="flex min-h-[1.3em] flex-wrap items-center gap-x-3 gap-y-1 font-display text-xl font-extrabold leading-tight md:mt-1 md:text-3xl"
          >
            {status}
          </p>
          {/* 訳が無い時も、行は空けない（広い画面では、押す所の高さを、下にそろえる） */}
          {note && (
            <p className="mt-0.5 text-base leading-snug text-ink-soft md:mt-1.5 md:text-xl">
              {note}
            </p>
          )}
        </div>
        <div
          className={cx(
            "col-span-2 flex gap-3 md:gap-4",
            window && "md:mt-auto md:pt-5",
            window && wide && "lg:mt-0",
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
    <div ref={ref} className="col-span-2 scroll-mb-4 md:scroll-mb-32">
      {children}
    </div>
  );
}
