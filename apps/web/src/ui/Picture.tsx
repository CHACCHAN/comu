import type { ReactNode } from "react";
import { cx } from "./cx";
import { PICTURE_FILL } from "./room-picture";

/** 絵の種類。部屋の絵（RoomPicture）と同じ描き方で、部屋ではない物を描く。 */
export type PictureKind =
  | "devices"
  | "tablet"
  | "tablet-code"
  | "tablet-done"
  | "tablet-expired"
  | "tablet-add"
  | "camera"
  | "light"
  | "switch"
  | "home-devices"
  | "phone-code"
  | "person"
  | "room-add"
  | "server"
  | "bell"
  | "board"
  | "sky"
  | "photo"
  | "quake"
  | "bin";

/** 機器の体（明るい時はココア、暗い時はクリーム）と、画面・紙の白い所。 */
const B = "fill-frame";
const W = "fill-surface";
/** 機器の体の上に引く線。 */
const ON_B = "stroke-on-frame";
/** 人や物の、あたたかい色の面（部屋の絵と同じ）。 */
const CLAY = PICTURE_FILL.clay;
const CREAM = PICTURE_FILL.cream;

/** 横に置いたタブレット。画面の中身は、絵ごとに変える。 */
function tablet(screen: string, inside?: ReactNode) {
  return (
    <>
      <rect x="7" y="10" width="66" height="45" rx="7.5" className={B} />
      <rect x="14.5" y="17.5" width="51" height="30" rx="3" className={screen} />
      {inside}
    </>
  );
}

/**
 * 絵の中身（80×64）。線は墨の色、`G` は灯りの所に付ける class。`lit` は、点いている時だけ描く物（照明の光）に使う。
 */
const PICTURES: Record<PictureKind, (G: string, lit: boolean) => ReactNode> = {
  // パソコンとスマホ（人が使う物）
  devices: (G) => (
    <>
      <rect x="8" y="9" width="42" height="30" rx="4.5" className={W} />
      <path d="M17 20h15M17 27.5h9" />
      <path d="M5.5 39h47l3.5 9H2Z" className={B} />
      <rect x="47" y="18" width="26" height="41" rx="6" className={B} />
      <rect x="52" y="24" width="16" height="24" rx="2.5" className={G} />
      <path d="M57.5 53.5h5" className={ON_B} />
    </>
  ),
  // 壁のタブレット（画面に、名札と灯り）
  tablet: (G) =>
    tablet(
      W,
      <>
        <rect x="21" y="27" width="24" height="11" rx="5.5" className={B} />
        <circle cx="54.5" cy="32.5" r="5" className={G} />
      </>,
    ),
  // 番号が出ているタブレット
  "tablet-code": (G) =>
    tablet(
      W,
      <g strokeWidth="2.4">
        {[19.5, 27, 34.5, 45, 52.5, 60].map((x, index) => (
          <rect
            key={x}
            x={x - 3}
            y="26.5"
            width="6"
            height="12"
            rx="2"
            className={index < 3 ? B : G}
          />
        ))}
      </g>,
    ),
  // 登録できたタブレット（画面に、丸の印）
  "tablet-done": (G) =>
    tablet(G, <path d="m29.5 32.5 7.5 7.5L51 25.5" strokeWidth="4.6" className="stroke-on-sun" />),
  // 期限が切れた番号（消えた画面と、時計）
  "tablet-expired": (G) => (
    <>
      <rect x="4" y="17" width="58" height="40" rx="7" className={B} />
      <rect x="10.5" y="23.5" width="45" height="27" rx="3" className="fill-line" />
      <circle cx="60" cy="20" r="14" className={G} />
      <path d="M60 12v8.5l5.5 3.5" />
    </>
  ),
  // タブレットを足す
  "tablet-add": (G) => (
    <>
      <rect x="4" y="9" width="58" height="40" rx="7" className={B} />
      <rect x="10.5" y="15.5" width="45" height="27" rx="3" className={W} />
      <circle cx="61" cy="45" r="13" className={G} />
      <path d="M61 38.5v13M54.5 45h13" />
    </>
  ),
  // 壁に付けたカメラ。レンズの奥に灯り
  camera: (G) => (
    <>
      <rect x="9" y="49" width="26" height="8" rx="4" className={W} />
      <path d="M22 49v-6.5l7-5" />
      <rect x="21" y="10" width="50" height="31" rx="8" className={B} />
      <circle cx="54" cy="25.5" r="10" className={W} />
      <circle cx="54" cy="25.5" r="4.5" className={G} />
      <path d="M30 19h7" className={ON_B} />
    </>
  ),
  // 天井から下がった照明。点いている間は、笠の下の電球が灯り、光の筋が出る
  light: (G, lit) => (
    <>
      <path d="M40 3v12" />
      <path d="M21 37 29.5 15h21L59 37Z" className={PICTURE_FILL.clay} />
      <path d="M31.5 37a8.5 8.5 0 0 0 17 0Z" className={G} />
      {lit && <path d="M40 52v7M25 48l-4.5 5M55 48l4.5 5" />}
    </>
  ),
  // 壁のスイッチ（入っている間は、押す所の上が灯る）
  switch: (G) => (
    <>
      <rect x="21" y="5" width="38" height="54" rx="7" className={W} />
      <rect x="30.5" y="15" width="19" height="34" rx="4.5" className={B} />
      <rect x="34" y="18.5" width="12" height="13.5" rx="2.5" className={G} />
    </>
  ),
  // 家と、家につながった機器（Home Assistant にある物。カメラに限らない）
  "home-devices": (G) => (
    <>
      <path d="M43 36.5 56 27M43 45.5h11" />
      <rect x="9" y="31" width="34" height="25" rx="4" className={CREAM} />
      <path d="M4 34 26 14.5 48 34Z" className={CLAY} />
      <rect x="20" y="41" width="12" height="15" rx="2.5" className={B} />
      <circle cx="63" cy="21" r="8" className={G} />
      <rect x="54" y="38" width="20" height="16" rx="4.5" className={B} />
      <path d="M59.5 46h9" className={ON_B} />
    </>
  ),
  // 番号を入れるスマホ
  "phone-code": (G) => (
    <>
      <rect x="23" y="3" width="34" height="58" rx="7.5" className={B} />
      <rect x="28.5" y="9.5" width="23" height="40" rx="3" className={W} />
      <rect x="32" y="14" width="16" height="8" rx="2.5" strokeWidth="2.4" className={G} />
      <g className="fill-ink stroke-none">
        {[28.5, 35, 41.5].flatMap((y) =>
          [34, 40, 46].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" />),
        )}
      </g>
      <path d="M37 55h6" className={ON_B} />
    </>
  ),
  // 人（ログインした管理者）
  person: (G) => (
    <>
      <path d="M17 58c0-13 10-21.5 23-21.5S63 45 63 58Z" className={CLAY} />
      <circle cx="40" cy="20.5" r="12" className={CREAM} />
      <circle cx="61" cy="43" r="11" className={G} />
      <path d="m55.8 43.2 3.6 3.6 6.4-7" />
    </>
  ),
  // 部屋を足す
  "room-add": (G) => (
    <>
      <rect x="11" y="27" width="42" height="29" rx="4.5" className={CREAM} />
      <path d="M4 31 32 8l28 23Z" className={CLAY} />
      <rect x="26" y="39" width="12" height="17" rx="2.8" className={B} />
      <circle cx="61" cy="45" r="13" className={G} />
      <path d="M61 38.5v13M54.5 45h13" />
    </>
  ),
  // 鳴っている鐘（家の音）
  bell: (G) => (
    <>
      <path d="M40 11c-10 0-17 8-17 18v9l-6.5 9.5h47L57 38v-9c0-10-7-18-17-18Z" className={CLAY} />
      <path d="M40 6v5" />
      <circle cx="40" cy="52.5" r="5.5" className={G} />
      <path d="M11 22c-3.2 5.2-3.2 11.8 0 17M69 22c3.2 5.2 3.2 11.8 0 17" />
    </>
  ),
  // 家の中のサーバー（箱）
  server: (G) => (
    <>
      <rect x="20" y="8" width="40" height="48" rx="6" className={B} />
      <path d="M29 20h22M29 30h22" className={ON_B} />
      <circle cx="40" cy="44" r="5" className={G} />
    </>
  ),
  // ホームの配置（ます目に置いた面）
  board: (G) => (
    <>
      <rect x="7" y="8" width="66" height="48" rx="7.5" className={W} />
      <rect x="14" y="15" width="20" height="14" rx="3" className={B} />
      <rect x="14" y="35" width="20" height="14" rx="3" className={G} />
      <rect x="40" y="15" width="26" height="34" rx="3" className={B} />
      <path d="M46 24h14M46 31h9" className={ON_B} />
    </>
  ),
  // 天気（日と雲）
  sky: (G) => (
    <>
      <circle cx="29" cy="24" r="10.5" className={G} />
      <path d="M29 5.5v3M10.5 24h3M15.5 10.5l2.2 2.2M42.5 10.5l-2.2 2.2" />
      <path
        d="M31 55h29a10.5 10.5 0 0 0 1.5-20.9 14.5 14.5 0 0 0-27.8 2.4A9.5 9.5 0 0 0 31 55Z"
        className={CREAM}
      />
    </>
  ),
  // 写真立て
  photo: (G) => (
    <>
      <rect x="9" y="8" width="62" height="48" rx="6.5" className={B} />
      <rect x="16.5" y="15.5" width="47" height="33" rx="2.5" className={W} />
      <circle cx="29" cy="26.5" r="4.5" className={G} />
      <path d="M18 47l13.5-12 8 7.5 7-6L62 47" />
    </>
  ),
  // 地震の知らせ（揺れを書いた紙）
  quake: (G) => (
    <>
      <rect x="8" y="9" width="64" height="46" rx="6.5" className={W} />
      <path d="M14 32h8l3.5-9 6 21 6.5-27 6 23 4.5-12 3 4H66" />
      <circle cx="62" cy="18.5" r="5" className={G} />
    </>
  ),
  // ごみ箱（削除）
  bin: () => (
    <>
      <path d="M23 22h34l-3 31.5a5 5 0 0 1-5 4.5H31a5 5 0 0 1-5-4.5Z" className={W} />
      <path d="M34.5 31.5v16M45.5 31.5v16" />
      <path d="M33 14v-3.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3V14" />
      <rect x="17" y="14" width="46" height="8.5" rx="4.25" className="fill-danger" />
    </>
  ),
};

/**
 * 部屋ではない物の絵（端末・人・足す・削除）。自分で描いた線画で、外の画像は使わない。
 * `lit` の時は、絵の中の灯りの所（画面・印）が、はちみつ色に点く。
 * 機器の体は骨組みの色（明るい時はココア、暗い時はクリーム）、人・家・鐘は、部屋の絵と同じテラコッタとクリーム。
 * 飾りなので読み上げない。大きさは、置く側が `className` で決める（縦横の比は 5:4）。
 */
export function Picture({
  kind,
  lit = true,
  className,
}: {
  kind: PictureKind;
  lit?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("shrink-0 text-ink", className)}
    >
      {PICTURES[kind](cx("transition-[fill] duration-500", lit ? "fill-sun" : "fill-line"), lit)}
    </svg>
  );
}
