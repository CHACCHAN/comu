import type { Camera, Device, Room } from "@comu/shared";
import { Button } from "../../ui/Button";
import { MegaphoneIcon } from "../../ui/icons";
import { ListRow } from "../../ui/ListRow";
import { Stagger } from "../../ui/motion";
import { Plate } from "../../ui/Plate";
import { RoomWell } from "./RoomWell";
import { RoomStatusLine, useRoomStatus } from "./room-status";
import type { RoomStatus } from "./status";

/**
 * 部屋の一覧（狭い画面の「部屋」のタブ）。部屋ごとの行（絵・表札・いまの様子。`ListRow`）が並び、押すと、その部屋の面が開く。
 * いちばん上に「放送・まとめて呼ぶ」。つながらない部屋の行は、形は同じまま、薄くなる。
 */
export function RoomIndex({
  rooms,
  devices,
  cameras,
  selfDeviceId,
  onOpen,
  onBroadcast,
}: {
  rooms: Room[];
  devices: Device[];
  cameras: Camera[];
  selfDeviceId?: string;
  onOpen: (roomId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
}) {
  const statusOf = useRoomStatus(devices, cameras, selfDeviceId);
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-extrabold md:text-3xl">部屋</h1>
      {onBroadcast && (
        <Button variant="primary" size="lg" shine block onClick={onBroadcast}>
          <MegaphoneIcon className="size-7 shrink-0" />
          放送・まとめて呼ぶ
        </Button>
      )}
      <Stagger as="ul" aria-label="部屋" className="flex flex-col gap-3">
        {rooms.map((room) => (
          <RoomRow
            key={room.id}
            room={room}
            status={statusOf(room)}
            onOpen={() => onOpen(room.id)}
          />
        ))}
      </Stagger>
    </section>
  );
}

/** 部屋の 1 行。押すと、その部屋の面が開く。名前は部屋の名前、説明は、いまの様子。 */
function RoomRow({ room, status, onOpen }: { room: Room; status: RoomStatus; onOpen: () => void }) {
  const lit = status.kind === "callable" || status.kind === "activity" || status.kind === "self";
  return (
    <ListRow
      tone="surface"
      label={room.name}
      onOpen={onOpen}
      off={status.kind === "offline" || status.kind === "unknown" || status.kind === "empty"}
      icon={
        <RoomWell
          room={room}
          lit={lit}
          className="h-14 w-18 bg-well"
          pictureClassName="h-10 w-auto"
        />
      }
      title={<Plate>{room.name}</Plate>}
      detail={
        // 「ここ」の札を、レールの選んだ項目と同じ、表札の色にする（`RailChip` の `group-data-selected:`）
        <span data-selected className="group contents">
          <RoomStatusLine status={status} />
        </span>
      }
    />
  );
}
