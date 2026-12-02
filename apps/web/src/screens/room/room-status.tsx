import type { Camera, Device, Room } from "@comu/shared";
import { ACTIVITY_WORDS } from "../../calls/ongoing";
import { useConnectionLost, usePresence } from "../../realtime/RealtimeProvider";
import { STATUS_WORDS } from "../../status-words";
import { CameraIcon, PhoneIcon, PinIcon } from "../../ui/icons";
import { RailChip, RailLamp } from "../../ui/Rail";
import { useActivity } from "../OngoingCalls";
import { type RoomStatus, roomStatusOf } from "./status";

/** 部屋ごとの、いまの様子（キオスクのレールと、部屋の一覧で、同じ物）。 */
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
          {STATUS_WORDS.here}
        </RailChip>
      );
    case "callable":
      return (
        <>
          <RailLamp state="lit" />
          {STATUS_WORDS.callable}
        </>
      );
    case "offline":
      return (
        <>
          <RailLamp state="off" />
          {STATUS_WORDS.offline}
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
      return STATUS_WORDS.empty;
    case "unknown":
      return STATUS_WORDS.unknown;
  }
}
