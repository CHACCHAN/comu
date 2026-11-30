import type { Device, Room } from "@comu/shared";
import { SoundPanel } from "../../sound-panel/SoundPanel";
import { Dialog } from "../../ui/Dialog";
import { SpeakerIcon } from "../../ui/icons";
import { Plate } from "../../ui/Plate";

/**
 * 「音」を押して開く、効果音の並び（サウンドパネル）。押した音が、そのタブレットで鳴る。
 * 効果音は、通話の途中のタブレットでも鳴らせる。続けて鳴らせるように、鳴らしても閉じない。
 */
export function SoundDialog({
  device,
  room,
  onClose,
}: {
  device: Device;
  room: Room;
  onClose: () => void;
}) {
  return (
    <Dialog title="音を鳴らす" size="wide" onClose={onClose}>
      {/* どこで鳴るか（部屋の表札と、タブレットの名前） */}
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-lg font-bold sm:text-xl">
        <SpeakerIcon className="size-7 shrink-0 text-ink-soft" />
        <Plate className="text-lg! sm:text-xl!">{room.name}</Plate>
        <span className="min-w-0 break-words">
          <span className="font-display font-extrabold">{device.name}</span> で鳴ります
        </span>
      </p>
      <SoundPanel device={device} />
    </Dialog>
  );
}
