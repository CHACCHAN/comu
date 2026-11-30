import type { Device, Room } from "@comu/shared";
import { useState } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { CALL_REACH_REASON } from "../calls/reach";
import { errorMessage } from "../messages";
import { SoundPanel } from "../sound-panel/SoundPanel";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { PhoneIcon, SpeakerIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { useActivity } from "./OngoingCalls";
import { DeviceRows, ReachLine, ROOM_LAMP, RoomWell, useRoomState } from "./room-parts";

/**
 * 開いた部屋。絵・名札・その部屋の端末と、操作（「呼び出す」と、その横の「音を鳴らす」）。
 * 「音を鳴らす」を押すと、同じ所がサウンドパネル（効果音の並び）に替わる。
 * つながっている端末の全部が、通話の途中の部屋は、「呼び出す」の代わりに、そのことを言う
 * （その通話に入るのは、「いまの様子」の「参加する」から）。効果音は、通話の途中でも鳴らせる。
 */
export function RoomDialog({
  room,
  devices,
  selfDeviceId,
  calling,
  canManage,
  onClose,
}: {
  room: Room;
  devices: Device[];
  selfDeviceId?: string;
  calling?: ReturnType<typeof useStartCall>;
  canManage: boolean;
  onClose: () => void;
}) {
  const [view, setView] = useState<"room" | "sounds">("room");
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

  return (
    <Dialog title={room.name} onClose={onClose}>
      {view === "sounds" ? (
        <SoundPanel room={room} onBack={() => setView("room")} />
      ) : (
        <>
          <div className="flex items-center gap-4">
            <RoomWell
              room={room}
              lit={reach === "online"}
              className="h-24 w-28 bg-well sm:h-28 sm:w-36"
              pictureClassName="h-16 w-auto sm:h-20"
            />
            <div className="flex min-w-0 flex-col items-start gap-1">
              <Plate lamp={ROOM_LAMP[reach]}>{room.name}</Plate>
              {devices.length > 0 && <ReachLine reach={reach} lost={lost} />}
            </div>
          </div>

          {devices.length === 0 ? (
            <p className="text-ink-soft">
              この部屋には、まだ端末がありません。
              {canManage && "「管理」のタブで、端末を追加できます。"}
            </p>
          ) : (
            <DeviceRows devices={devices} presences={presences} selfDeviceId={selfDeviceId} />
          )}

          {calling && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                {callReach === "ok" && !allBusy ? (
                  <Button
                    variant="primary"
                    size="lg"
                    className="px-4!"
                    aria-label={`「${room.name}」を呼び出す`}
                    busy={calling.pending === room.id}
                    disabled={calling.busy}
                    onClick={async () => {
                      const started = await calling.start(room.id, {
                        kind: "call",
                        target: { type: "rooms", roomIds: [room.id] },
                      });
                      // 通話の画面に替わる。断られた時は、開いたまま、理由を出す
                      if (started) onClose();
                    }}
                  >
                    {calling.pending !== room.id && <PhoneIcon className="size-6 shrink-0" />}
                    呼び出す
                  </Button>
                ) : (
                  <p className="flex min-h-touch-lg items-center justify-center rounded-md bg-well px-3 py-2 text-center text-sm text-ink-soft">
                    {callReason}
                  </p>
                )}
                <Button
                  size="lg"
                  className="px-4!"
                  aria-label={`「${room.name}」で音を鳴らす`}
                  // 鳴らせるのは、つながっているタブレット（自分を除く）がある時。通話の途中でも鳴らせる
                  disabled={callReach !== "ok"}
                  onClick={() => setView("sounds")}
                >
                  <SpeakerIcon className="size-6 shrink-0" />
                  音を鳴らす
                </Button>
              </div>
              {callFailure !== null && <Notice tone="danger">{errorMessage(callFailure)}</Notice>}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
