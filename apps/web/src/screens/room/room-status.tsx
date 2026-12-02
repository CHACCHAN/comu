import type { Camera, Device, Room } from "@comu/shared";
import { useConnectionLost, usePresence } from "../../realtime/RealtimeProvider";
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
