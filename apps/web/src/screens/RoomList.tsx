import type { Device, Room } from "@comu/shared";
import { useId } from "react";
import { lastSeenText } from "../time";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { TabletIcon } from "../ui/icons";
import { ListRow } from "../ui/ListRow";
import { Plate } from "../ui/Plate";

type Props = {
  rooms: Room[];
  devices: Device[];
  /** この画面を出しているタブレット自身。一覧の中で印を付ける。 */
  selfDeviceId?: string;
  /** 渡すと、部屋・端末に「変更」が出る（管理者だけ）。 */
  onEditRoom?: (room: Room) => void;
  onEditDevice?: (device: Device) => void;
  /** 横に並べる数を控える（狭い場所に置く時）。 */
  narrow?: boolean;
};

/** 部屋ごとの端末の一覧。部屋は、名札を掛けた 1 枚の面として出す。 */
export function RoomList({
  rooms,
  devices,
  selfDeviceId,
  onEditRoom,
  onEditDevice,
  narrow = false,
}: Props) {
  return (
    <div
      className={cx(
        "grid items-start gap-x-6 gap-y-10 pt-4 md:grid-cols-2",
        narrow ? "lg:grid-cols-1 2xl:grid-cols-2" : "xl:grid-cols-3",
      )}
    >
      {rooms.map((room) => (
        <RoomPanel
          key={room.id}
          room={room}
          devices={devices.filter((device) => device.roomId === room.id)}
          selfDeviceId={selfDeviceId}
          onEditRoom={onEditRoom}
          onEditDevice={onEditDevice}
        />
      ))}
    </div>
  );
}

function RoomPanel({
  room,
  devices,
  selfDeviceId,
  onEditRoom,
  onEditDevice,
}: Omit<Props, "rooms" | "narrow"> & { room: Room }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="rounded-lg bg-surface px-5 pb-2 sm:px-6">
      <div className="flex min-h-9 items-start justify-between gap-3">
        <h2 id={headingId} className="-mt-4 min-w-0">
          <Plate>{room.name}</Plate>
        </h2>
        {onEditRoom && (
          <Button
            variant="quiet"
            className="mt-1 -mr-3 px-3"
            aria-label={`部屋「${room.name}」を変更`}
            onClick={() => onEditRoom(room)}
          >
            部屋を変更
          </Button>
        )}
      </div>

      {devices.length === 0 ? (
        <p className="pt-3 pb-5 text-ink-soft">
          この部屋には、まだ端末がありません。
          {onEditRoom && "「端末を追加」から登録できます。"}
        </p>
      ) : (
        <ul>
          {devices.map((device) => (
            <ListRow
              key={device.id}
              icon={<TabletIcon />}
              title={device.name}
              detail={lastSeenText(device.lastSeenAt)}
              badge={
                device.id === selfDeviceId && (
                  <span className="rounded-full bg-lamp px-2.5 py-0.5 text-sm font-bold text-on-lamp">
                    この端末
                  </span>
                )
              }
              action={
                onEditDevice && (
                  <Button
                    variant="quiet"
                    className="-mr-3 px-3"
                    aria-label={`端末「${device.name}」を変更`}
                    onClick={() => onEditDevice(device)}
                  >
                    変更
                  </Button>
                )
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}
