import { cx } from "./cx";

/**
 * 部屋の画像（管理者が入れた写真や絵）。名前から選んだ絵（`RoomPicture`）の代わりに出す。
 * 置いた入れ物を、いっぱいに埋める（はみ出す分は切る）。入れ物の側に `relative` と `overflow-hidden` が要る。
 * `lit` でない時（その部屋がいまつながらない）は、薄くなる。飾りなので読み上げない。
 */
export function RoomPhoto({
  src,
  lit = true,
  className,
}: {
  /** `useRoomImage` が返す URL。 */
  src: string;
  lit?: boolean;
  className?: string;
}) {
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className={cx(
        "absolute inset-0 size-full animate-fade object-cover transition-opacity duration-500",
        !lit && "opacity-55",
        className,
      )}
    />
  );
}
