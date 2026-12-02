import type { Camera, Device, Room, Switch } from "@comu/shared";
import { RoomStatusLine } from "../screens/room/RoomStatusLine";
import { useRoomStatus } from "../screens/room/room-status";
import { HomeIcon, MoreIcon, PeopleIcon } from "../ui/icons";
import { Rail } from "../ui/Rail";
import { Wordmark } from "../ui/Wordmark";
import type { Place } from "./place";

/** レールの行の鍵。部屋は `room:<id>`。「その他」は行き先ではなく、ダイアログを開く。 */
const ROOM = "room:";
type RailId = "home" | "people" | "more" | `${typeof ROOM}${string}`;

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
 * キオスクの、左のレール（のれん）。上の端に「comu」、ホーム・部屋（1 つずつ、いまの様子と）・人（いま開いている人の数の札）、
 * いちばん下に「その他」。行き先の 1 つは、クライアントの上の帯（`client/ClientNav.tsx`）と同じ部品（`ui/NavItem.tsx`）。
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
  const choose = (id: RailId) => {
    if (id === "more") onMore();
    else if (id === "home" || id === "people") onChoose({ kind: id });
    else onChoose({ kind: "room", roomId: id.slice(ROOM.length) });
  };
  return (
    <Rail<RailId>
      label="行き先"
      brand={<Wordmark />}
      // カメラの面を開いている時も、その部屋を選んである
      value={place.kind === "room" ? `${ROOM}${place.roomId}` : place.kind}
      onChange={choose}
      items={[
        { id: "home", label: "ホーム", icon: <HomeIcon /> },
        ...rooms.map((room) => {
          const status = statusOf(room);
          return {
            id: `${ROOM}${room.id}` as const,
            label: room.name,
            status: <RoomStatusLine status={status} />,
            off: status.kind === "offline",
          };
        }),
        {
          id: "people",
          label: "人",
          icon: <PeopleIcon />,
          badge: online,
          badgeLabel: `いま ${online} 人`,
        },
        { id: "more", label: "その他", icon: <MoreIcon />, end: true },
      ]}
    />
  );
}
