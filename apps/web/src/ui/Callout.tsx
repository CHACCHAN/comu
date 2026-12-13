import type { ReactNode } from "react";
import { cx } from "./cx";

type Tone = "sun" | "lamp";

const TONE: Record<Tone, { box: string; badge: string }> = {
  // してほしい事がある（出られなかった呼び出し）
  sun: { box: "bg-sun-wash ring-sun", badge: "bg-sun text-on-sun" },
  // いま起きている（続いている通話・サーバーとつなぎ直している）
  lamp: { box: "bg-lamp-wash ring-lamp", badge: "bg-lamp text-on-lamp" },
};

/**
 * 気づいてほしい知らせの面（出られなかった呼び出し・続いている通話・サーバーとつなぎ直している）。
 * うすく色の差した、丸い面（一覧の面と同じ丸み。ガラスにはしない）に、丸い印・見出し・様子の 1 言・補足・押す所。
 * `Notice`（1 行の知らせ）の、操作のある兄。
 *   スマホ     … 上に印と言葉、下の段に押す所（横に並べ、入らなければ次の段へ回る）
 *   広い画面   … 左に印と言葉、右に押す所（`stacked` は、広い画面でも縦に積む: 細い面の中に置く時。
 *                 縦に置いたタブレットのキオスクも、中身の幅が狭いので、スマホと同じに積む）
 * 細い面（幅 17rem まで。ホームの「いまの様子」の列）の中では、印を上に、言葉をまん中に寄せる。
 * 読み上げの名前は、`titleId` を付けて、置く側が `aria-labelledby` で指す（か、`aria-label` を渡す）。
 */
export function Callout({
  as: Tag = "div",
  tone,
  badge,
  badgeMotion,
  title,
  titleId,
  big = false,
  status,
  detail,
  actions,
  stacked = false,
  className,
  children,
  ...rest
}: {
  as?: "div" | "section";
  tone: Tone;
  /** 丸い印の中の絵（アイコン）。 */
  badge?: ReactNode;
  /** 印の動き（`animate-wiggle` など。出た時の 1 度だけの物）。 */
  badgeMotion?: string;
  /** 見出し（何の知らせか・誰と誰か）。 */
  title: ReactNode;
  titleId?: string;
  /** 見出しを、1 段大きくする（誰と誰がつないでいるか、を主役にする時）。 */
  big?: boolean;
  /** いまの様子の 1 言（`StatusChip`・`StatusLamp` と言葉）。 */
  status?: ReactNode;
  /** 補足（誰から・いつ）。折れる時は、物の切れ目で次の行に回る。 */
  detail?: ReactNode;
  /** 押す所（主役 1 つと、脇の 1 つまで）。 */
  actions?: ReactNode;
  stacked?: boolean;
  className?: string;
  /** 下に続ける物（短い 1 行・うまくいかなかった知らせ）。 */
  children?: ReactNode;
  role?: "status";
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <Tag
      className={cx(
        "flex flex-col gap-3 rounded-card p-4 ring-1",
        // 縦に置いたタブレット（キオスク）は、中身の幅が狭いので、スマホと同じに、縦に積む（横に並べるのは `lg` から）
        !stacked &&
          "md:flex-row md:items-center md:gap-5 md:px-5 kiosk:max-lg:flex-col kiosk:max-lg:items-stretch",
        TONE[tone].box,
        className,
      )}
      {...rest}
    >
      <div
        className={cx(
          "flex min-w-0 flex-1 items-center gap-3 md:gap-4",
          "[@container_(max-width:17rem)]:flex-col [@container_(max-width:17rem)]:text-center",
        )}
      >
        {badge && (
          <span
            aria-hidden="true"
            className={cx(
              "flex size-11 shrink-0 items-center justify-center rounded-full md:size-14 [&>svg]:size-6 md:[&>svg]:size-8",
              TONE[tone].badge,
              badgeMotion,
            )}
          >
            {badge}
          </span>
        )}
        <div className="flex min-w-0 max-w-full flex-1 flex-col gap-1">
          <p
            id={titleId}
            className={cx(
              "max-w-full break-words font-display font-extrabold leading-snug",
              big ? "text-xl md:text-2xl" : "text-lg md:text-xl",
            )}
          >
            {title}
          </p>
          {status && (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-extrabold leading-snug md:text-xl [@container_(max-width:17rem)]:justify-center">
              {status}
            </p>
          )}
          {detail && (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-base leading-snug text-ink-soft md:text-lg [@container_(max-width:17rem)]:justify-center">
              {detail}
            </p>
          )}
        </div>
      </div>
      {actions && (
        // スマホと、縦に積む時は、押す所が幅を分け合う（入らなければ、次の段へ回る。細い面でも言葉が折れないように、
        // 左右の余白を詰める）。広い画面では、言葉の右に、元の幅で並ぶ
        <div
          className={cx(
            "flex flex-wrap gap-3 *:grow *:px-3",
            stacked
              ? "md:*:px-3"
              : "md:shrink-0 md:flex-nowrap md:*:grow-0 md:*:px-8 kiosk:max-lg:flex-wrap kiosk:max-lg:*:grow kiosk:max-lg:*:px-3",
          )}
        >
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}
