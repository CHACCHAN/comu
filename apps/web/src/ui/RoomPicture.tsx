import type { ReactNode } from "react";
import { cx } from "./cx";
import { PICTURE_FILL, type RoomPictureKind, roomPictureKind } from "./room-picture";

/** 絵の中の塗り。テラコッタの所・クリームの所・「灯り」の所（部屋がつながると、はちみつ色に点く）。 */
const B = PICTURE_FILL.clay;
const W = PICTURE_FILL.cream;

/** 絵の中身（80×64）。線は墨の色、`G` は灯りの所に付ける class。 */
const PICTURES: Record<RoomPictureKind, (G: string) => ReactNode> = {
  // ソファ（リビング・居間）
  sofa: (G) => (
    <>
      <rect x="16" y="13" width="48" height="29" rx="9" className={B} />
      <rect x="31" y="21" width="18" height="14" rx="4.5" className={G} />
      <rect x="21" y="34" width="38" height="15" rx="5" className={W} />
      <rect x="8" y="28" width="15" height="24" rx="7" className={B} />
      <rect x="57" y="28" width="15" height="24" rx="7" className={B} />
      <path d="M16 52v5M64 52v5" />
    </>
  ),
  // なべ（キッチン・台所）
  pot: (G) => (
    <>
      <path d="M27 12c-2.6-2.6 2.6-4.6 0-7.2M53 12c-2.6-2.6 2.6-4.6 0-7.2" />
      <path d="M18 30h44v14a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10V30Z" className={B} />
      <path d="M20 30a20 12.5 0 0 1 40 0Z" className={W} />
      <circle cx="40" cy="16" r="3.4" className={G} />
      <path d="M18 37h-6M62 37h6" />
    </>
  ),
  // 食卓（ダイニング）
  table: (G) => (
    <>
      <rect x="22" y="18" width="12" height="12" rx="2.5" className={G} />
      <path d="M34 21.5h2.5a2.6 2.6 0 0 1 0 5.2H34" />
      <ellipse cx="54" cy="26.5" rx="10" ry="3.6" className={W} />
      <rect x="9" y="30" width="62" height="7.5" rx="3.75" className={B} />
      <path d="M40 37.5V55M27 56h26" />
    </>
  ),
  // ベッド（寝室）
  bed: (G) => (
    <>
      <path d="M10 14v42M70 36v20" />
      <rect x="10" y="34" width="60" height="15" rx="4" className={W} />
      <rect x="15" y="24" width="19" height="12" rx="5.5" className={G} />
      <rect x="38" y="29" width="32" height="20" rx="6" className={B} />
    </>
  ),
  // 机と電気スタンド（書斎）
  desk: (G) => (
    <>
      <path d="M22 36V22" />
      <path d="M13 22h18l-4.5-12h-9Z" className={G} />
      <rect x="45" y="20" width="22" height="16" rx="3" className={W} />
      <rect x="8" y="36" width="64" height="7.5" rx="3.75" className={B} />
      <path d="M15 43.5V57M65 43.5V57" />
    </>
  ),
  // 扉（玄関）
  door: (G) => (
    <>
      <path d="M11 56h58" />
      <rect x="24" y="7" width="32" height="49" rx="4.5" className={B} />
      <rect x="30" y="13" width="20" height="17" rx="3.5" className={G} />
      <circle cx="49.5" cy="39" r="2.7" className={W} />
    </>
  ),
  // 積み木（こども部屋）
  blocks: (G) => (
    <>
      <rect x="11" y="34" width="24" height="22" rx="4.5" className={B} />
      <rect x="39" y="34" width="24" height="22" rx="4.5" className={W} />
      <path d="M25 34 37 13l12 21Z" className={G} />
      <circle cx="66" cy="23" r="6" className={B} />
    </>
  ),
  // 湯ぶね（お風呂・洗面）
  bath: (G) => (
    <>
      <circle cx="22" cy="19" r="4.6" className={W} />
      <circle cx="33" cy="11" r="3.2" className={W} />
      <circle cx="44" cy="25" r="6" className={G} />
      <path d="M62 32V15a5.5 5.5 0 0 0-11 0" />
      <path d="M8 32h64v6a14 14 0 0 1-14 14H22A14 14 0 0 1 8 38v-6Z" className={B} />
      <path d="M20 52.5 17 58M60 52.5l3 5.5" />
    </>
  ),
  // 階段（2 階・廊下）
  stairs: (G) => (
    <>
      <rect x="12" y="9" width="16" height="16" rx="3.5" className={G} />
      <path d="M20 9v16M12 17h16" />
      <path d="M9 56V46h15V35h15V24h15V13h17v43Z" className={B} />
    </>
  ),
  // 木とお日さま（庭・ベランダ）
  garden: (G) => (
    <>
      <circle cx="61" cy="16" r="7.5" className={G} />
      <path d="M30 56V40" />
      <circle cx="30" cy="27" r="15.5" className={B} />
      <path d="M8 56h64M54 56c0-7 3-10 7-10.5M62 56c0-4-2-6.5-4-7.5" />
    </>
  ),
  // 家（そのほかの部屋）
  house: (G) => (
    <>
      <rect x="17" y="28" width="46" height="28" rx="4.5" className={W} />
      <path d="M9 32 40 8l31 24Z" className={B} />
      <rect x="34" y="39" width="12" height="17" rx="2.8" className={B} />
      <rect x="22" y="37" width="8" height="8" rx="2" className={G} />
      <rect x="50" y="37" width="8" height="8" rx="2" className={G} />
    </>
  ),
};

/**
 * 部屋の絵。名前に入っている言葉（リビング・キッチン・寝室…）から選ぶ。自分で描いた線画で、外の画像は使わない。
 * `lit`（その部屋がいまつながる）の時は、絵の中の灯り（窓・電気スタンドなど）が、はちみつ色に点く。
 * 塗りは、明るい時も暗い時も同じ色（テラコッタ・クリーム・はちみつ）。線だけが、地に合わせて変わる。
 * 飾りなので読み上げない。大きさは、置く側が `className` で決める（縦横の比は 5:4）。
 */
export function RoomPicture({
  name,
  lit = false,
  className,
}: {
  name: string;
  lit?: boolean;
  className?: string;
}) {
  const glow = cx("transition-[fill] duration-500", lit ? "fill-sun" : "fill-line");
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
      {PICTURES[roomPictureKind(name)](glow)}
    </svg>
  );
}
