import type { Camera, Room } from "@comu/shared";
import { CameraView } from "../cameras/CameraView";
import { PanTiltPad } from "../cameras/PanTiltPad";
import { Dialog } from "../ui/Dialog";
import { Plate } from "../ui/Plate";
import { CameraDetail } from "./room-parts";

/**
 * 開いたカメラ。置いてある部屋と、いまの映像（開いている間だけ受ける）。
 * 首振りできるカメラは、映像の横（狭い画面では下）に、向きを変える十字のボタンが出る。
 */
export function WatchCameraDialog({
  camera,
  room,
  onClose,
}: {
  camera: Camera;
  room: Room;
  onClose: () => void;
}) {
  return (
    <Dialog title={camera.name} size={camera.panTilt ? "wide" : "md"} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Plate className="text-base!">{room.name}</Plate>
        <span className="text-sm leading-6 text-ink-soft">
          <CameraDetail camera={camera} />
        </span>
      </div>
      <div className="grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
        <CameraView camera={camera} />
        {camera.panTilt && <PanTiltPad camera={camera} />}
      </div>
    </Dialog>
  );
}
