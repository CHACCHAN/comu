import type { Device, Room } from "@comu/shared";
import { useState } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { errorMessage } from "../messages";
import { useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { SoundPanel } from "../sound-panel/SoundPanel";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { PhoneIcon, SpeakerIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { useActivity } from "./OngoingCalls";
import { DeviceDetail, DeviceWell } from "./room-parts";

/**
 * 開いたタブレット。絵・置いてある部屋・いまの様子と、操作（「呼び出す」と、その横の「音を鳴らす」）。
 * 呼び出すと、そのタブレット 1 台だけが鳴る（同じ部屋のほかのタブレットは鳴らない）。
 * 「音を鳴らす」を押すと、同じ所がサウンドパネル（効果音の並び）に替わる。効果音は、通話の途中でも鳴らせる。
 * 呼び出せない時（この端末・つながっていない・通話の途中）は、「呼び出す」の代わりに、そのことを言う。
 */
export function TabletDialog({
  device,
  room,
  selfDeviceId,
  calling,
  onClose,
}: {
  device: Device;
  room: Room;
  selfDeviceId?: string;
  calling?: ReturnType<typeof useStartCall>;
  onClose: () => void;
}) {
  const [view, setView] = useState<"tablet" | "sounds">("tablet");
  const presence = usePresence()(device.id);
  const lost = useConnectionLost();
  const activity = useActivity()(device.id);
  const self = device.id === selfDeviceId;
  const online = presence === "online";
  const canCall = !self && online && activity === null;
  const callReason = self
    ? "この端末です。"
    : activity !== null
      ? "通話が終わると、呼び出せます。"
      : presence === "offline"
        ? "つながると、呼び出せます。"
        : lost
          ? "いまは分かりません。"
          : null;
  const callFailure = calling?.failure?.where === device.id ? calling.failure.error : null;

  return (
    <Dialog title={device.name} onClose={onClose}>
      {view === "sounds" ? (
        <SoundPanel device={device} onBack={() => setView("tablet")} />
      ) : (
        <>
          <div className="flex items-center gap-4">
            <DeviceWell
              kind="tablet"
              lit={online}
              className="h-24 w-28 sm:h-28 sm:w-36"
              pictureClassName="h-16 w-auto sm:h-20"
            />
            <div className="flex min-w-0 flex-col items-start gap-1.5">
              <Plate className="text-base!">{room.name}</Plate>
              <p className="text-sm leading-6 text-ink-soft">
                <DeviceDetail device={device} presence={presence} />
              </p>
              {self && (
                <span className="rounded-full bg-blue px-2.5 py-0.5 font-display text-sm font-extrabold text-on-blue">
                  この端末
                </span>
              )}
            </div>
          </div>

          {calling && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                {canCall ? (
                  <Button
                    variant="primary"
                    size="lg"
                    className="px-4!"
                    aria-label={`「${device.name}」を呼び出す`}
                    busy={calling.pending === device.id}
                    disabled={calling.busy}
                    onClick={async () => {
                      const started = await calling.start(device.id, {
                        kind: "call",
                        target: { type: "device", deviceId: device.id },
                      });
                      // 通話の画面に替わる。断られた時は、開いたまま、理由を出す
                      if (started) onClose();
                    }}
                  >
                    {calling.pending !== device.id && <PhoneIcon className="size-6 shrink-0" />}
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
                  aria-label={`「${device.name}」で音を鳴らす`}
                  // 鳴らせるのは、つながっているほかのタブレット。通話の途中でも鳴らせる
                  disabled={self || !online}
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
