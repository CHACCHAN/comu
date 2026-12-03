import type { Camera, Device, Room } from "@comu/shared";
import { useEffect, useState } from "react";
import type { useStartCall } from "../../calls/CallProvider";
import { usePanTiltCamera } from "../../queries";
import { usePresence } from "../../realtime/RealtimeProvider";
import { useActivity } from "../OngoingCalls";

/**
 * カメラの面の働き（`screens/room/CameraFace.tsx` が使う。キオスクとクライアントが、同じ面を置く）。
 *   `moving`   … 首振り（`usePanTiltCamera`）。`homing` は、「元の向き」へ戻している間
 *   `callable` … その部屋に、呼べるタブレットがあるか（この端末のほかに、つながっていて、通話の途中でない物）
 *   `callRoom` … その部屋を呼ぶ。始まったら、カメラの面を閉じる（通話の画面に替わる。終わったら、部屋の面に戻る）
 *   `problem`  … うまくいかなかった事（首振りか、呼び出し）
 *   `wide`     … 映像を、見えている広さいっぱいに広げているか（`setWide`。広げている間は、Esc でも戻る。
 *                ダイアログが前に出ている時の Esc は、そちらの物）
 *   `audio`    … カメラの音が届いているか（`setAudio` を、映像の窓の `onAudio` に渡す）。`sound` は、鳴らしているか
 *                （初めは鳴らさない。壁のタブレットが、いきなり鳴り出さないように）
 */
export function useCameraFace({
  camera,
  room,
  devices,
  selfDeviceId,
  calling,
  onClose,
}: {
  camera: Camera;
  room: Room;
  /** その部屋のタブレット。 */
  devices: Device[];
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  onClose: () => void;
}) {
  const moving = usePanTiltCamera();
  const [wide, setWide] = useState(false);
  const [audio, setAudio] = useState(false);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    if (!wide) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && document.querySelector("dialog[open]") === null) setWide(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [wide]);

  const presenceOf = usePresence();
  const activityOf = useActivity();
  // この画面から始めた通話の印（`useStartCall` の失敗を、この画面にだけ出す）
  const where = `camera:${camera.id}`;
  const callable = devices.some(
    (device) =>
      device.id !== selfDeviceId &&
      presenceOf(device.id) === "online" &&
      activityOf(device.id) === null,
  );
  const callFailure = calling.failure?.where === where ? calling.failure.error : null;
  const callRoom = async () => {
    const started = await calling.start(where, {
      kind: "call",
      target: { type: "rooms", roomIds: [room.id] },
    });
    if (started) onClose();
  };
  return {
    moving,
    homing: moving.isPending && moving.variables?.direction === "home",
    goHome: () => moving.mutate({ cameraId: camera.id, direction: "home" }),
    callable,
    callPending: calling.pending === where,
    callRoom,
    problem: moving.isError ? moving.error : callFailure,
    wide,
    setWide,
    audio,
    setAudio,
    sound,
    setSound,
  };
}
