import { RoomName } from "./Plate";
import { RoomPhoto } from "./RoomPhoto";
import { RoomPicture } from "./RoomPicture";
import { roomPictureKind } from "./room-picture";

/**
 * 入れている名前と画像で、部屋がどう出るかを、その場で見せる（絵か画像と、部屋の名前）。飾りなので、読み上げない。
 * 名前に入っている言葉で絵が変わる（リビングならソファ、キッチンならなべ）。
 * 形は、うすい輪の丸い枠（面の中の小さな物の丸み）に、絵の窓と、名前の字。
 */
export function RoomPreview({ name, image }: { name: string; image: string | undefined }) {
  const shown = name.trim();
  return (
    <div aria-hidden="true" className="flex items-center gap-4 rounded-inset p-2 ring-1 ring-line">
      <span className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-inset bg-well">
        {image === undefined ? (
          <span key={roomPictureKind(shown)} className="flex animate-fade">
            <RoomPicture name={shown} lit={shown !== ""} className="h-12 w-auto" />
          </span>
        ) : (
          <RoomPhoto key={image} src={image} />
        )}
      </span>
      {/* まだ名前が無い間は、名前の所を空けておく（絵だけ） */}
      {shown && (
        <span className="flex min-w-0 items-center">
          <RoomName>{shown}</RoomName>
        </span>
      )}
    </div>
  );
}
