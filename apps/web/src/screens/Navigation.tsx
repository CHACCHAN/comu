import type { Camera, Device, Room } from "@comu/shared";
import type { ReactNode } from "react";
import { ACTIVITY_WORDS } from "../calls/ongoing";
import { useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { BottomTabs } from "../ui/BottomTabs";
import {
  CameraIcon,
  GearIcon,
  HomeIcon,
  MoreIcon,
  PeopleIcon,
  PhoneIcon,
  PinIcon,
  RoomsIcon,
} from "../ui/icons";
import { Rail, RailButton, RailChip, RailItem, RailLamp } from "../ui/Rail";
import { useActivity } from "./OngoingCalls";
import type { Place } from "./place";
import { type RoomStatus, roomStatusOf } from "./room/status";

type Props = {
  place: Place;
  onChoose: (place: Place) => void;
  rooms: readonly Room[];
  devices: readonly Device[];
  cameras: readonly Camera[];
  /** いま comu を開いている、ほかの人の数。 */
  online: number;
  /** この画面を出しているタブレット自身（タブレットの画面だけ）。その部屋に「ここ」と出す。 */
  selfDeviceId?: string;
  /** 管理者か。「管理」の行き先を出す。 */
  canManage?: boolean;
  /** 「その他」（文字サイズ・画面の色）を開く。 */
  onMore: () => void;
  /** 部屋が 1 つも無い時に、部屋の並ぶ所に出す物（管理者には「部屋を追加」、ほかの人には、そのこと）。 */
  noRooms?: ReactNode;
};

/**
 * 広い画面の左のレール（のれん）。ホーム・部屋（1 つずつ、いまの様子と）・人・管理、いちばん下に「その他」。
 * 部屋が多い家では、レールだけを送る（利用者が決めた）。
 */
export function NavRail({
  place,
  onChoose,
  rooms,
  devices,
  cameras,
  online,
  selfDeviceId,
  canManage = false,
  onMore,
  noRooms,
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
      {rooms.length === 0 && noRooms ? (
        <li className="ml-3 w-[calc(100%-2rem)] animate-pop">{noRooms}</li>
      ) : null}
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
      {canManage && (
        <RailItem
          name="管理"
          icon={<GearIcon />}
          size="sm"
          selected={place.kind === "manage"}
          onSelect={() => onChoose({ kind: "manage" })}
        />
      )}
    </Rail>
  );
}

type TabId = "home" | "rooms" | "people" | "manage" | "more";

/** 狭い画面（スマホ）の、下の行き先のタブ。部屋は、「部屋」のタブの一覧から開く。 */
export function NavTabs({
  place,
  onChoose,
  online,
  canManage = false,
  onMore,
}: Pick<Props, "place" | "onChoose" | "online" | "canManage" | "onMore">) {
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
        ...(canManage ? [{ id: "manage" as const, label: "管理", icon: <GearIcon /> }] : []),
        { id: "more", label: "その他", icon: <MoreIcon /> },
      ]}
    />
  );
}

/** 部屋ごとの、いまの様子（レールとスマホの部屋の一覧で同じ物）。 */
export function useRoomStatus(
  devices: readonly Device[],
  cameras: readonly Camera[],
  selfDeviceId?: string,
): (room: Room) => RoomStatus {
  const presenceOf = usePresence();
  const activityOf = useActivity();
  const lost = useConnectionLost();
  return (room) => {
    const status = roomStatusOf({
      devices: devices.filter((device) => device.roomId === room.id),
      cameras: cameras.filter((camera) => camera.roomId === room.id),
      presenceOf,
      activityOf,
      selfDeviceId,
    });
    // サーバーとつながっていない間は、通話や「呼べる」を言わない（古いかもしれないので）
    if (lost && status.kind !== "self" && status.kind !== "camera" && status.kind !== "empty") {
      return { kind: "unknown" };
    }
    return status;
  };
}

/** 部屋の様子の 1 行（レールの項目・部屋の一覧）。言葉と、灯り・札の形で言う。 */
export function RoomStatusLine({ status }: { status: RoomStatus }) {
  switch (status.kind) {
    case "activity":
      return (
        <RailChip tone="lamp" icon={<PhoneIcon />}>
          {ACTIVITY_WORDS[status.activity]}
        </RailChip>
      );
    case "self":
      return (
        <RailChip tone="plate" icon={<PinIcon />}>
          ここ
        </RailChip>
      );
    case "callable":
      return (
        <>
          <RailLamp state="lit" />
          呼べる
        </>
      );
    case "offline":
      return (
        <>
          <RailLamp state="off" />
          つながらない
        </>
      );
    case "camera":
      return (
        <>
          <CameraIcon className="size-6 shrink-0" />
          カメラ
        </>
      );
    case "empty":
      return "端末なし";
    case "unknown":
      return "分かりません";
  }
}
