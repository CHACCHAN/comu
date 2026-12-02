import type { Camera, Device, Room, Switch } from "@comu/shared";
import type { ReactNode } from "react";
import { useRoomStatus } from "../screens/room/room-status";
import { Button } from "../ui/Button";
import { MegaphoneIcon } from "../ui/icons";
import { LineList } from "../ui/LineList";
import { PageBody, PageHead, PageSection } from "../ui/WebPage";
import { RoomRow } from "./rows";

/**
 * クライアント（スマホ・パソコン）の、部屋の一覧。細い線で区切った行（部屋の名前と、いまの様子）が並び、
 * 押すと、その部屋の面（`screens/room/RoomFace.tsx`）が開く。見出しの右に「放送・まとめて呼ぶ」。
 * 様子の決め方は、キオスクのレールと同じ（`useRoomStatus`）。つながらない部屋の行は、様子の字が薄くなる。
 */
export function ClientRooms({
  rooms,
  devices,
  cameras,
  switches,
  onOpen,
  onBroadcast,
  empty,
}: {
  rooms: Room[];
  devices: Device[];
  cameras: Camera[];
  switches: Switch[];
  onOpen: (roomId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
  /** 部屋が 1 つも無い時に出す案内。 */
  empty: ReactNode;
}) {
  const statusOf = useRoomStatus(devices, cameras, switches);
  return (
    <>
      <PageHead
        title="部屋"
        action={
          onBroadcast && (
            <Button onClick={onBroadcast}>
              <MegaphoneIcon className="size-6 shrink-0" />
              放送・まとめて呼ぶ
            </Button>
          )
        }
      />
      {rooms.length === 0 ? (
        <PageBody>{empty}</PageBody>
      ) : (
        <PageSection>
          <LineList aria-label="部屋">
            {rooms.map((room) => (
              <RoomRow
                key={room.id}
                room={room}
                status={statusOf(room)}
                onOpen={() => onOpen(room.id)}
              />
            ))}
          </LineList>
        </PageSection>
      )}
    </>
  );
}
