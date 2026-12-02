import type { Room } from "@comu/shared";
import { useRef } from "react";
import { useRoomImage } from "../../queries";
import { WARM_WELL } from "../../ui/Card";
import { cx } from "../../ui/cx";
import { RoomPhoto } from "../../ui/RoomPhoto";
import { RoomPicture } from "../../ui/RoomPicture";

/**
 * 部屋の絵のくぼみ。つながる部屋は、明かりが点いたように、あたたかい色になり、絵の中の灯りも点く。
 * 点いた時に、絵が 1 度だけ跳ねる（最初から点いている時は、動かさない）。
 * 管理者が画像を入れた部屋は、絵の代わりに、その画像がくぼみをいっぱいに埋める（つながらない間は、薄くなる）。
 * 大きさは、置く側が決める（`className` はくぼみ、`pictureClassName` は絵）。
 */
export function RoomWell({
  room,
  lit,
  className,
  pictureClassName,
}: {
  room: Pick<Room, "id" | "name" | "imageVersion">;
  lit: boolean;
  className?: string;
  pictureClassName?: string;
}) {
  const image = useRoomImage(room);
  const seen = useRef({ lit, changed: false });
  if (seen.current.lit !== lit) seen.current = { lit, changed: true };
  return (
    <div
      className={cx(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-md",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute inset-0 transition-opacity duration-500",
          WARM_WELL,
          lit ? "opacity-100" : "opacity-0",
        )}
      />
      {image === undefined ? (
        <span className={cx("relative flex", lit && seen.current.changed && "animate-hop")}>
          <RoomPicture name={room.name} lit={lit} className={pictureClassName} />
        </span>
      ) : (
        <RoomPhoto src={image} lit={lit} />
      )}
    </div>
  );
}
