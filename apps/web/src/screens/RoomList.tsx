import type { Device, Room } from "@comu/shared";
import { useState } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { Item, Presence, Stagger } from "../ui/motion";
import { Plate } from "../ui/Plate";
import { Tile } from "../ui/Tile";
import { RoomDialog } from "./RoomDialog";
import { devicesOf, ReachLine, ROOM_LAMP, RoomWell, useRoomState } from "./room-parts";

type Props = {
  rooms: Room[];
  devices: Device[];
  /** この画面を出しているタブレット自身。一覧の中で印を付ける。 */
  selfDeviceId?: string;
  /** 渡すと、開いた部屋に「呼び出す」と「音を鳴らす」が出る。 */
  calling?: ReturnType<typeof useStartCall>;
  /** 管理者か。端末の無い部屋に、登録の入口を案内する。 */
  canManage?: boolean;
};

/**
 * 部屋のタイルの並び。1 部屋が 1 枚で、絵・名札・いまつながるかだけを載せる（狭い画面でも 2 枚ずつ並ぶ）。
 * 押すと、その部屋が開き（`RoomDialog`）、端末の一覧と「呼び出す」「音を鳴らす」が出る（操作の前に 1 度開く。利用者が決めた）。
 * 部屋が増えた・減った時は、タイルが跳ねて出て、残りが空いた所へ滑る。
 */
export function RoomList({ rooms, devices, selfDeviceId, calling, canManage = false }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rooms.find((room) => room.id === openId);
  return (
    <>
      <Stagger className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-4">
        {rooms.map((room) => (
          <Item key={room.id} className="flex">
            <RoomTile
              room={room}
              devices={devicesOf(devices, room)}
              selfDeviceId={selfDeviceId}
              onOpen={() => setOpenId(room.id)}
            />
          </Item>
        ))}
      </Stagger>
      <Presence>
        {open !== undefined && (
          <RoomDialog
            key={open.id}
            room={open}
            devices={devicesOf(devices, open)}
            selfDeviceId={selfDeviceId}
            calling={calling}
            canManage={canManage}
            onClose={() => setOpenId(null)}
          />
        )}
      </Presence>
    </>
  );
}

function RoomTile({
  room,
  devices,
  selfDeviceId,
  onOpen,
}: {
  room: Room;
  devices: Device[];
  selfDeviceId?: string;
  onOpen: () => void;
}) {
  const { reach, lost } = useRoomState(devices, selfDeviceId);
  const here = devices.some((device) => device.id === selfDeviceId);
  return (
    <Tile
      label={`「${room.name}」を開く`}
      current={here}
      onOpen={onOpen}
      picture={
        <RoomWell
          room={room}
          lit={reach === "online"}
          className="h-14 w-16 bg-well sm:h-16 sm:w-20"
          pictureClassName="h-10 w-auto sm:h-12"
        />
      }
      title={
        <Plate lamp={ROOM_LAMP[reach]} className="text-base! sm:text-lg!">
          {room.name}
        </Plate>
      }
      status={
        devices.length === 0 ? (
          <span className="text-sm leading-6 text-ink-soft">端末がありません</span>
        ) : (
          <ReachLine reach={reach} lost={lost} />
        )
      }
    />
  );
}
