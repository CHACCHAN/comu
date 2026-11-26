// 通話の画面で使う絵。部屋の絵（src/ui/RoomPicture.tsx）・アイコン（src/ui/icons.tsx）と同じ描き方にそろえる。
import type { ReactNode } from "react";
import { useRoomImageOf } from "../queries";
import { cx } from "../ui/cx";
import { RoomPhoto } from "../ui/RoomPhoto";
import { RoomPicture } from "../ui/RoomPicture";

/** 鈴（呼び出し）。src/ui/icons.tsx と同じ、24px の線のアイコン。 */
export function BellIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? "size-6 shrink-0"}
    >
      <path d="M12 2.8v1.6" />
      <path d="M6.2 16.2v-5.6a5.8 5.8 0 0 1 11.6 0v5.6l1.7 2.3h-15l1.7-2.3Z" />
      <path d="M10 21a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

/**
 * 人の絵（スマホやパソコンから、かけてきた人）。部屋の絵と同じ 80×64・同じ線。
 * `lit` の時は、手に持ったスマホの画面が黄に点く。
 */
function PersonPicture({ lit, className }: { lit: boolean; className?: string }) {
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
      <path d="M14 57c0-11.5 9.5-19 22-19s22 7.5 22 19Z" className="fill-blue" />
      <circle cx="36" cy="22" r="12.5" className="fill-surface" />
      <rect
        x="55"
        y="26"
        width="14"
        height="23"
        rx="3.4"
        className={cx("transition-[fill] duration-500", lit ? "fill-sun" : "fill-line")}
      />
      <path d="M60 44.5h4" />
    </svg>
  );
}

const DISH_SIZE = {
  /**
   * 呼び出されている時の主役。画面の高さから、帯・名札・押す所の分（rem）を引いた残りに合わせて縮む
   * （文字サイズ「大」でも、はみ出さない）。
   */
  hero: "size-[clamp(7rem,calc(100dvh-33rem),min(15rem,60vw))] border-[0.45rem]",
  /** 呼び出している相手。狭い画面では、下にこちらの映り方も置くので、その分も引く。 */
  lg: "size-[clamp(5rem,calc(100dvh-41rem),min(12rem,46vw))] border-[0.4rem] lg:size-[min(13rem,calc(100dvh-26rem))]",
  /** 2 枚を横に並べる時（つないでいる途中）。 */
  duo: "size-[min(11rem,22dvh,30vw)] border-[0.35rem]",
  md: "size-24 border-[0.3rem]",
  sm: "size-13 border-[0.2rem]",
} as const;

/**
 * 皿。部屋の絵（部屋の無い相手は、人の絵）を、丸い皿に載せて出す。通話の相手は、どの場面でもこの形。
 * 管理者が画像を入れた部屋（`roomId` で探す）は、絵の代わりに、その画像が皿をいっぱいに埋める。
 *   `lit`     つながっている・鳴っている（皿があたたかい色になり、絵の中の灯りが点く）
 *   `dim`     もういない（出なかった・切った）
 *   `waves`   後ろで、輪が広がり続ける（いま鳴っている）
 * 飾りなので読み上げない。名前は、置く側が名札（`Plate`）で添える。
 */
export function Dish({
  room,
  roomId,
  size = "md",
  lit = true,
  dim = false,
  waves = false,
  className,
  children,
}: {
  /** 部屋の名前。部屋の無い相手（利用者）は null。 */
  room: string | null;
  /** その部屋の id。分かっていれば、部屋の画像を探す。 */
  roomId?: string | null;
  size?: keyof typeof DISH_SIZE;
  lit?: boolean;
  dim?: boolean;
  waves?: boolean;
  className?: string;
  /** 皿の縁に付ける印（鈴など）。 */
  children?: ReactNode;
}) {
  const image = useRoomImageOf(room === null ? null : roomId);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative isolate inline-flex shrink-0 transition-opacity duration-300",
        dim && "opacity-55",
        className,
      )}
    >
      {waves && (
        <>
          <span className="call-wave -z-1" />
          <span className="call-wave -z-1" />
        </>
      )}
      <span
        className={cx(
          "relative flex items-center justify-center overflow-hidden rounded-full border-surface bg-well shadow-ledge ring-[0.09rem] ring-line-strong",
          DISH_SIZE[size],
        )}
      >
        {/* 点いている時の、あたたかい色。色そのものは動かさず、重ねた面の濃さだけを変える */}
        <span
          className={cx(
            "absolute inset-0 bg-sun-wash transition-opacity duration-500",
            lit ? "opacity-100" : "opacity-0",
          )}
        />
        {room === null ? (
          <PersonPicture lit={lit} className="relative h-[54%] w-auto" />
        ) : image !== undefined ? (
          <RoomPhoto src={image} />
        ) : (
          <RoomPicture name={room} lit={lit} className="relative h-[54%] w-auto" />
        )}
      </span>
      {children}
    </span>
  );
}
