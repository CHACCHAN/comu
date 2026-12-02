import type { Camera, Device, Room, Switch } from "@comu/shared";
import { useRoomStatus } from "../screens/room/room-status";
import { HomeIcon, MoreIcon, PeopleIcon } from "../ui/icons";
import { Rail, RailButton, RailItem, RailLamp } from "../ui/Rail";
import type { Place } from "./place";
import { RoomStatusLine } from "./RoomStatusLine";

type Props = {
  place: Place;
  onChoose: (place: Place) => void;
  rooms: readonly Room[];
  devices: readonly Device[];
  cameras: readonly Camera[];
  switches: readonly Switch[];
  /** いま comu を開いている、ほかの人の数。 */
  online: number;
  /** この画面を出しているタブレット自身。その部屋に「ここ」と出す。 */
  selfDeviceId: string;
  /** 「その他」（文字サイズ・画面の色）を開く。 */
  onMore: () => void;
};

/**
 * キオスクの、左のレール（のれん）。ホーム・部屋（1 つずつ、いまの様子と）・人、いちばん下に「その他」。
 * キオスクの行き先は、どの幅でも、これだけ（下のタブは持たない）。クライアントの行き先は、別（上の帯。`client/ClientNav.tsx`）。
 * 部屋が多い家では、レールだけを送る（利用者が決めた）。
 */
export function KioskRail({
  place,
  onChoose,
  rooms,
  devices,
  cameras,
  switches,
  online,
  selfDeviceId,
  onMore,
}: Props) {
  const statusOf = useRoomStatus(devices, cameras, switches, selfDeviceId);
  return (
    <Rail
      label="行き先"
      footer={
        <RailButton icon={<MoreIcon />} onClick={onMore}>
          その他
        </RailButton>
      }
    >
      <RailItem
        name="ホーム"
        icon={<HomeIcon />}
        size="sm"
        selected={place.kind === "home"}
        onSelect={() => onChoose({ kind: "home" })}
      />
      {rooms.map((room) => {
        const status = statusOf(room);
        return (
          <RailItem
            key={room.id}
            name={room.name}
            status={<RoomStatusLine status={status} />}
            off={status.kind === "offline"}
            selected={place.kind === "room" && place.roomId === room.id}
            onSelect={() => onChoose({ kind: "room", roomId: room.id })}
          />
        );
      })}
      <RailItem
        name="人"
        icon={<PeopleIcon />}
        status={
          online > 0 ? (
            <>
              <RailLamp state="lit" />
              いま {online} 人
            </>
          ) : (
            "いません"
          )
        }
        selected={place.kind === "people"}
        onSelect={() => onChoose({ kind: "people" })}
      />
    </Rail>
  );
}
