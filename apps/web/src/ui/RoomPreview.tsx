import { WARM_WELL } from "./Card";
import { cx } from "./cx";
import { RoomName } from "./Plate";
import { RoomPhoto } from "./RoomPhoto";
import { RoomPicture } from "./RoomPicture";
import { roomPictureKind } from "./room-picture";

/**
 * 入れている名前と画像で、部屋がどう出るかを、その場で見せる（絵か画像と、部屋の名前）。飾りなので、読み上げない。
 * 名前に入っている言葉で絵が変わる（リビングならソファ、キッチンならなべ）。変わる時は、跳ねて入れ替わる。
 * キオスクの形は、くぼみの面に、白い窓と表札。クライアントは、細い線の枠に、絵の升と、名前の字。
 */
export function RoomPreview({ name, image }: { name: string; image: string | undefined }) {
  const shown = name.trim();
  return (
    <div
      aria-hidden="true"
      className={cx(
        "flex items-center gap-4 rounded-md p-3 transition-colors duration-300",
        "client:items-stretch client:gap-0 client:rounded-none client:border client:border-line client:bg-transparent client:p-0",
        shown ? WARM_WELL : "bg-well",
      )}
    >
      <span className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface client:rounded-none client:border-line client:border-r client:bg-transparent">
        {image === undefined ? (
          <span key={roomPictureKind(shown)} className="flex animate-pop">
            <RoomPicture name={shown} lit={shown !== ""} className="h-12 w-auto" />
          </span>
        ) : (
          <RoomPhoto key={image} src={image} />
        )}
      </span>
      {/* まだ名前が無い間は、名前の所を空けておく（絵だけ） */}
      {shown && (
        <span className="flex min-w-0 client:items-center client:px-4">
          <RoomName>{shown}</RoomName>
        </span>
      )}
    </div>
  );
}
