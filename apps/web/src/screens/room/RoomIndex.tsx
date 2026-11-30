import type { Camera, Device, Room } from "@comu/shared";
import { type ReactNode, useId } from "react";
import { Button } from "../../ui/Button";
import { CARD } from "../../ui/Card";
import { cx } from "../../ui/cx";
import { ChevronRightIcon, MegaphoneIcon } from "../../ui/icons";
import { Item, Stagger } from "../../ui/motion";
import { Plate } from "../../ui/Plate";
import { RoomStatusLine, useRoomStatus } from "../Navigation";
import { RoomWell } from "../room-parts";
import type { RoomStatus } from "./status";

/**
 * 部屋の一覧（狭い画面の「部屋」のタブ）。部屋ごとに大きな行（絵・表札・いまの様子）が並び、押すと、その部屋の面が開く。
 * いちばん上に「放送・まとめて呼ぶ」。つながらない部屋の行は、レールと同じく、点線の縁で平らにする。
 */
export function RoomIndex({
  rooms,
  devices,
  cameras,
  selfDeviceId,
  onOpen,
  onBroadcast,
  empty,
}: {
  rooms: Room[];
  devices: Device[];
  cameras: Camera[];
  selfDeviceId?: string;
  onOpen: (roomId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
  /** 部屋が 1 つも無い時に出す案内。 */
  empty?: ReactNode;
}) {
  const statusOf = useRoomStatus(devices, cameras, selfDeviceId);
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-extrabold md:text-3xl">部屋</h1>
      {onBroadcast && (
        <Button variant="primary" size="lg" shine block className="text-xl!" onClick={onBroadcast}>
          <MegaphoneIcon className="size-8 shrink-0" />
          放送・まとめて呼ぶ
        </Button>
      )}
      {rooms.length === 0 && empty !== undefined ? (
        empty
      ) : (
        <Stagger as="ul" aria-label="部屋" className="flex flex-col gap-3">
          {rooms.map((room) => (
            <Item as="li" key={room.id}>
              <RoomRow room={room} status={statusOf(room)} onOpen={() => onOpen(room.id)} />
            </Item>
          ))}
        </Stagger>
      )}
    </section>
  );
}

/** 部屋の 1 行。押すと、その部屋の面が開く。名前は部屋の名前、説明は、いまの様子。 */
function RoomRow({ room, status, onOpen }: { room: Room; status: RoomStatus; onOpen: () => void }) {
  const statusId = useId();
  const off = status.kind === "offline";
  const lit = status.kind === "callable" || status.kind === "activity" || status.kind === "self";
  return (
    <button
      type="button"
      aria-label={room.name}
      aria-describedby={statusId}
      onClick={onOpen}
      className={cx(
        "pressable flex min-h-24 w-full items-center gap-3.5 rounded-lg p-3 pr-4 text-left",
        off ? "border-[0.125rem] border-line-strong border-dashed" : CARD,
      )}
    >
      <RoomWell
        room={room}
        lit={lit}
        className={cx("h-16 w-20 bg-well", off && "opacity-70")}
        pictureClassName="h-12 w-auto"
      />
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <Plate className="text-xl!">{room.name}</Plate>
        <span
          id={statusId}
          // 「ここ」の札を、レールの選んだ項目と同じ、表札の色にする（`RailChip` の `group-data-selected:`）
          data-selected
          className={cx(
            "group",
            "flex max-w-full items-center gap-2 font-display text-lg font-bold leading-8",
            off || status.kind === "unknown" || status.kind === "empty"
              ? "text-ink-soft"
              : "text-ink",
          )}
        >
          <RoomStatusLine status={status} />
        </span>
      </span>
      <ChevronRightIcon className="size-8 shrink-0 text-ink-soft" />
    </button>
  );
}
