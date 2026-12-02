import type { Camera, Device, Room } from "@comu/shared";
import { RoomStatusLine, useRoomStatus } from "../screens/room/room-status";
import { BottomTabs } from "../ui/BottomTabs";
import { HomeIcon, MoreIcon, PeopleIcon, RoomsIcon } from "../ui/icons";
import { Rail, RailButton, RailItem, RailLamp } from "../ui/Rail";
import type { Place } from "./place";

type Props = {
  place: Place;
  onChoose: (place: Place) => void;
  rooms: readonly Room[];
  devices: readonly Device[];
  cameras: readonly Camera[];
  /** いま comu を開いている、ほかの人の数。 */
  online: number;
  /** この画面を出しているタブレット自身。その部屋に「ここ」と出す。 */
  selfDeviceId: string;
  /** 「その他」（文字サイズ・画面の色）を開く。 */
  onMore: () => void;
};

/**
 * キオスクの、広い画面の左のレール（のれん）。ホーム・部屋（1 つずつ、いまの様子と）・人、いちばん下に「その他」。
 * クライアントの行き先は、別（上の帯。`client/ClientNav.tsx`）。
 * 部屋が多い家では、レールだけを送る（利用者が決めた）。
 */
export function KioskRail({
  place,
  onChoose,
  rooms,
  devices,
  cameras,
  online,
  selfDeviceId,
  onMore,
}: Props) {
  const statusOf = useRoomStatus(devices, cameras, selfDeviceId);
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

type TabId = "home" | "rooms" | "people" | "more";

/** キオスクの、狭い画面の、下の行き先のタブ。部屋は、「部屋」のタブの一覧から開く。 */
export function KioskTabs({
  place,
  onChoose,
  online,
  onMore,
}: Pick<Props, "place" | "onChoose" | "online" | "onMore">) {
  const value: TabId =
    place.kind === "room" ? "rooms" : place.kind === "rooms" ? "rooms" : place.kind;
  return (
    <BottomTabs<TabId>
      label="行き先"
      value={value}
      onChange={(id) => {
        if (id === "more") onMore();
        else onChoose({ kind: id });
      }}
      tabs={[
        { id: "home", label: "ホーム", icon: <HomeIcon /> },
        { id: "rooms", label: "部屋", icon: <RoomsIcon /> },
        {
          id: "people",
          label: "人",
          icon: <PeopleIcon />,
          badge: online,
          badgeLabel: `いま ${online} 人`,
        },
        { id: "more", label: "その他", icon: <MoreIcon /> },
      ]}
    />
  );
}
