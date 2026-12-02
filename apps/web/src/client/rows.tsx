import type { Room } from "@comu/shared";
import { useRoomImage } from "../queries";
import { RoomStatusLine } from "../screens/room/RoomStatusLine";
import type { RoomStatus } from "../screens/room/status";
import { LineRow } from "../ui/LineList";
import { RoomThumb } from "../ui/RoomPhoto";

/**
 * 部屋の 1 行（クライアントの「部屋」の一覧。キオスクには、部屋の一覧は無い）。押すと、その部屋の面が開く。
 * 名前は部屋の名前、説明は、いまの様子。様子の 1 行は、キオスクのレールと同じ部品（`screens/room/RoomStatusLine.tsx`）。
 * タブレット・カメラ・照明・人の行（両方の側が使う）は `screens/rows.tsx`。
 */
export function RoomRow({
  room,
  status,
  onOpen,
}: {
  room: Room;
  status: RoomStatus;
  onOpen: () => void;
}) {
  const image = useRoomImage(room);
  return (
    <LineRow
      onOpen={onOpen}
      label={room.name}
      title={room.name}
      aside={image && <RoomThumb src={image} />}
      off={status.kind === "offline" || status.kind === "unknown" || status.kind === "empty"}
      detail={<RoomStatusLine status={status} />}
    />
  );
}
