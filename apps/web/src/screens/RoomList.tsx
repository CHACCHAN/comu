import type { Device, Room } from "@comu/shared";
import { useId } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { CALL_REACH_REASON } from "../calls/reach";
import { errorMessage } from "../messages";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { PhoneIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { useActivity } from "./OngoingCalls";
import { DeviceRows, devicesOf, ReachLine, ROOM_LAMP, RoomWell, useRoomState } from "./room-parts";

type Props = {
  rooms: Room[];
  devices: Device[];
  /** この画面を出しているタブレット自身。一覧の中で印を付ける。 */
  selfDeviceId?: string;
  /** 渡すと、いま呼び出せる部屋に「呼び出す」が出る。 */
  calling?: ReturnType<typeof useStartCall>;
  /** 管理者か。端末の無い部屋に、登録の入口を案内する。 */
  canManage?: boolean;
};

/**
 * 部屋のカードの並び。1 部屋が 1 枚で、絵・名札・いまつながるか・その部屋の端末・「呼び出す」を載せる。
 * 部屋がつながると、名札の灯りが点き、絵の中の灯りも点く。
 * つながっている端末の全部が、通話の途中の部屋は、「呼び出す」の代わりに、そのことを言う
 * （その通話に入るのは、「いまの様子」の「参加する」から）。
 * 部屋や端末が増えた・減った時は、カードが跳ねて出て、残りが空いた所へ滑る。
 */
export function RoomList({ rooms, devices, selfDeviceId, calling, canManage = false }: Props) {
  return (
    <Stagger className="grid items-stretch gap-4 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
      {rooms.map((room) => (
        <Item key={room.id} className="flex">
          <RoomCard
            room={room}
            devices={devicesOf(devices, room)}
            selfDeviceId={selfDeviceId}
            calling={calling}
            canManage={canManage}
          />
        </Item>
      ))}
    </Stagger>
  );
}

function RoomCard({
  room,
  devices,
  selfDeviceId,
  calling,
  canManage,
}: Omit<Props, "rooms"> & { room: Room }) {
  const headingId = useId();
  const { reach, presences, callReach, lost } = useRoomState(devices, selfDeviceId);
  const activityOf = useActivity();
  // 呼び出せるのは、つながっていて、通話の途中でない端末（自分を除く）が、1 台でもある時
  const allBusy =
    callReach === "ok" &&
    !devices.some(
      (device, index) =>
        device.id !== selfDeviceId &&
        presences[index] === "online" &&
        activityOf(device.id) === null,
    );
  const callReason = !calling
    ? null
    : allBusy
      ? "通話が終わると、呼び出せます。"
      : CALL_REACH_REASON[callReach];
  const callFailure = calling?.failure?.where === room.id ? calling.failure.error : null;
  const here = devices.some((device) => device.id === selfDeviceId);
  const lit = reach === "online";

  return (
    <section
      aria-labelledby={headingId}
      className={cx(CARD, "flex w-full flex-col gap-3 p-3.5 sm:p-4", here && "border-blue")}
    >
      <div className="flex items-center gap-3.5 sm:flex-col sm:items-stretch sm:gap-3">
        <RoomWell
          room={room}
          lit={lit}
          className="h-20 w-24 bg-well sm:w-auto"
          pictureClassName="h-14 w-auto sm:h-16"
        />
        <div className="flex min-w-0 flex-col items-start gap-1">
          <h3 id={headingId} className="max-w-full">
            <Plate lamp={ROOM_LAMP[reach]}>{room.name}</Plate>
          </h3>
          {devices.length > 0 && <ReachLine reach={reach} lost={lost} />}
        </div>
      </div>

      {devices.length === 0 ? (
        <p className="text-sm text-ink-soft">
          この部屋には、まだ端末がありません。
          {canManage && "「管理」のタブで、端末を追加できます。"}
        </p>
      ) : (
        <DeviceRows devices={devices} presences={presences} selfDeviceId={selfDeviceId} />
      )}

      {(calling || callFailure !== null) && (
        <div className="mt-auto flex flex-col gap-3 pt-1">
          {calling && callReach === "ok" && !allBusy && (
            <Button
              variant="primary"
              block
              aria-label={`「${room.name}」を呼び出す`}
              busy={calling.pending === room.id}
              disabled={calling.busy}
              onClick={() =>
                void calling.start(room.id, {
                  kind: "call",
                  target: { type: "rooms", roomIds: [room.id] },
                })
              }
            >
              {calling.pending !== room.id && <PhoneIcon />}
              呼び出す
            </Button>
          )}
          {callReason && (
            <p className="flex min-h-touch items-center justify-center rounded-md bg-well px-4 py-2 text-center text-sm text-ink-soft">
              {callReason}
            </p>
          )}
          {callFailure !== null && <Notice tone="danger">{errorMessage(callFailure)}</Notice>}
        </div>
      )}
    </section>
  );
}
