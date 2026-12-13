import type { Camera, Device, Room } from "@comu/shared";
import type { ReactNode } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { CarLine } from "../screens/CarLine";
import { useCarStatus } from "../screens/car";
import { Lists } from "../screens/Lists";
import { MissedCalls } from "../screens/MissedCalls";
import { OngoingCalls, useActivity } from "../screens/OngoingCalls";
import { useOnlinePeople } from "../screens/PeopleList";
import { tabletStateOf } from "../screens/room/tablet-state";
import { CameraRow, PersonRow, TabletRow } from "../screens/rows";
import { STATUS_WORDS } from "../status-words";
import { Button } from "../ui/Button";
import { MegaphoneIcon } from "../ui/icons";
import { LineList } from "../ui/LineList";
import {
  PageBand,
  PageBody,
  PageCard,
  PageGrid,
  PageHead,
  PageNote,
  PageSection,
} from "../ui/WebPage";

type Calling = ReturnType<typeof useStartCall>;

/**
 * クライアント（スマホ・パソコン）のホーム。手元の端末でいちばんしたい事＝「呼ぶ」を、開いてすぐ押せる一覧にする。
 * 壁のタブレットのホーム（時計・天気・ニュース・写真の掲示板）は、ここには置かない（手元の端末には、時計も天気も別にある）。
 *   見出しと「放送・まとめて呼ぶ」 → 出られなかった呼び出し・いまの通話 → 部屋ごとの升に、タブレット（呼ぶ）とカメラ（映す）
 *   → いま開いている人（呼ぶ）→ 家の様子（車があるか。見張っている時だけ）
 * 音を鳴らす・カメラの首振りは、「部屋」の面で。
 * いちばんしてほしい事の印（黄）は、出られなかった呼び出しの「呼び返す」だけ（「呼ぶ」が並ぶので、どれか 1 つを主役にできない）。
 */
export function ClientHome({
  userId,
  cameras,
  calling,
  onOpenCamera,
  onBroadcast,
  empty,
}: {
  /** この画面を使っている人（人の一覧に、自分は出さない）。 */
  userId: string;
  cameras: Camera[];
  calling: Calling;
  onOpenCamera: (roomId: string, cameraId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
  /** 部屋が 1 つも無い時に出す案内。 */
  empty: ReactNode;
}) {
  return (
    <>
      <PageHead
        title="ホーム"
        action={
          onBroadcast && (
            <Button onClick={onBroadcast}>
              <MegaphoneIcon />
              放送・まとめて呼ぶ
            </Button>
          )
        }
      />
      <PageBand>
        <MissedCalls calling={calling} />
        <OngoingCalls calling={calling} heading="h2" />
      </PageBand>
      <Lists wrap={(state) => <PageBody>{state}</PageBody>}>
        {(rooms, devices) =>
          rooms.length === 0 ? (
            <PageBody>{empty}</PageBody>
          ) : (
            <PageGrid>
              {rooms.map((room) => (
                <RoomDial
                  key={room.id}
                  room={room}
                  devices={devices.filter((device) => device.roomId === room.id)}
                  cameras={cameras.filter((camera) => camera.roomId === room.id)}
                  calling={calling}
                  onOpenCamera={(cameraId) => onOpenCamera(room.id, cameraId)}
                />
              ))}
            </PageGrid>
          )
        }
      </Lists>
      <PeopleDial userId={userId} calling={calling} />
      <HouseDial />
    </>
  );
}

/** 1 つの部屋の組。表札の下に、その部屋のタブレット（呼ぶ）とカメラ（映す）の行。 */
function RoomDial({
  room,
  devices,
  cameras,
  calling,
  onOpenCamera,
}: {
  room: Room;
  devices: Device[];
  cameras: Camera[];
  calling: Calling;
  onOpenCamera: (cameraId: string) => void;
}) {
  const presenceOf = usePresence();
  const activityOf = useActivity();
  const lost = useConnectionLost();
  return (
    <PageSection title={room.name}>
      {devices.length + cameras.length === 0 ? (
        <PageCard>
          <PageNote>{STATUS_WORDS.empty}</PageNote>
        </PageCard>
      ) : (
        <LineList>
          {devices.map((device) => (
            <TabletRow
              key={device.id}
              device={device}
              state={tabletStateOf({
                self: false,
                presence: presenceOf(device.id),
                activity: activityOf(device.id),
                lost,
              })}
              calling={calling}
            />
          ))}
          {cameras.map((camera) => (
            <CameraRow key={camera.id} camera={camera} onOpen={() => onOpenCamera(camera.id)} />
          ))}
        </LineList>
      )}
    </PageSection>
  );
}

/** いま comu を開いている人の段。1 人ずつの行に「呼ぶ」。 */
function PeopleDial({ userId, calling }: { userId: string; calling: Calling }) {
  const people = useOnlinePeople(userId);
  const activityOf = useActivity();
  return (
    <PageSection title="つながっている人">
      {people.length === 0 ? (
        <PageCard>
          <PageNote>いまは、誰もつながっていません</PageNote>
        </PageCard>
      ) : (
        <LineList>
          {people.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              activity={activityOf(person.id)}
              calling={calling}
            />
          ))}
        </LineList>
      )}
    </PageSection>
  );
}

/** 家の様子の段。いまは、車があるか（api が、カメラの絵から決める）だけ。見張っていない間は、段ごと出さない。 */
function HouseDial() {
  const car = useCarStatus();
  if (car === null) return null;
  return (
    <PageSection title="家の様子">
      <LineList>
        <CarLine />
      </LineList>
    </PageSection>
  );
}
