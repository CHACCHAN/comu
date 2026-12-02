import type { Camera, Device, Room, Switch } from "@comu/shared";
import { useState } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { errorMessage } from "../messages";
import { useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { OngoingCalls, useActivity } from "../screens/OngoingCalls";
import { roomPlanOf } from "../screens/room/room-plan";
import { SoundDialog } from "../screens/room/SoundDialog";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { LineList } from "../ui/LineList";
import { Presence } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { PageActions, PageBand, PageBody, PageHead, PageSection } from "../ui/WebPage";
import { CameraRow, SwitchRow, TabletRow } from "./rows";

/**
 * クライアント（スマホ・パソコン）の、1 つの部屋の面。この部屋のタブレットを呼ぶ・音を鳴らす、カメラを映す、照明を点ける・消す。
 * ホームと同じ、細い線で区切った一覧（キオスクの、大きなカードの面は `screens/room/RoomScreen.tsx`）。
 *   見出し（部屋の名前。上に、一覧へ戻る「部屋」）と、右に「<部屋> を呼ぶ」「放送・まとめて呼ぶ」
 *   → いまの通話（ある時だけ） → タブレット（呼ぶ・音）・カメラ（映す）・照明とスイッチ（点ける・消す）の行
 * 主役（黄の印）は、1 つの面に 1 つ。決め方は、キオスクと同じ（`roomPlanOf`）: 呼べるタブレットが 1 台だけなら、
 * その「呼ぶ」。何台もあれば、見出しの「<部屋> を呼ぶ」（部屋のタブレットの全部が鳴る）。タブレットが無ければ、カメラの「映す」。
 */
export function ClientRoom({
  room,
  devices,
  cameras,
  switches,
  calling,
  canManage,
  onOpenCamera,
  onBroadcast,
  onBack,
}: {
  room: Room;
  /** その部屋のタブレット。 */
  devices: Device[];
  /** その部屋のカメラ。 */
  cameras: Camera[];
  /** その部屋の照明とスイッチ。 */
  switches: Switch[];
  calling: ReturnType<typeof useStartCall>;
  /** 管理者か（端末の無い部屋で、追加する所を案内する）。 */
  canManage: boolean;
  onOpenCamera: (cameraId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
  /** 部屋の一覧へ戻る。 */
  onBack: () => void;
}) {
  const presenceOf = usePresence();
  const activityOf = useActivity();
  const lost = useConnectionLost();
  const [sounding, setSounding] = useState<string | null>(null);
  const { tablets, roomCall, primaryTablet, primaryCamera } = roomPlanOf({
    devices,
    cameras,
    presenceOf,
    activityOf,
    lost,
  });
  const soundDevice = devices.find((device) => device.id === sounding);
  const roomWhere = `room:${room.id}`;
  const roomPending = calling.pending === roomWhere;
  const roomFailure = calling.failure?.where === roomWhere ? calling.failure.error : null;

  return (
    <>
      <PageHead
        title={room.name}
        back={{ label: "部屋", "aria-label": "部屋の一覧に戻る", onClick: onBack }}
        action={
          (roomCall || onBroadcast) && (
            <PageActions>
              {roomCall && (
                <Button
                  variant="primary"
                  aria-label={`部屋「${room.name}」を呼び出す`}
                  busy={roomPending}
                  disabled={calling.busy}
                  onClick={() =>
                    void calling.start(roomWhere, {
                      kind: "call",
                      target: { type: "rooms", roomIds: [room.id] },
                    })
                  }
                >
                  {!roomPending && <PhoneIcon className="size-6 shrink-0" />}
                  {room.name} を呼ぶ
                </Button>
              )}
              {onBroadcast && (
                <Button onClick={onBroadcast}>
                  <MegaphoneIcon className="size-6 shrink-0" />
                  放送・まとめて呼ぶ
                </Button>
              )}
            </PageActions>
          )
        }
      />
      <PageBand>
        {roomFailure !== null && <Notice tone="danger">{errorMessage(roomFailure)}</Notice>}
        <OngoingCalls calling={calling} heading="h2" />
      </PageBand>
      {tablets.length + cameras.length + switches.length === 0 ? (
        <PageBody>
          <EmptyState title="この部屋には、まだ端末がありません">
            {canManage ? "設定で、端末を追加できます" : undefined}
          </EmptyState>
        </PageBody>
      ) : (
        <PageSection>
          <LineList aria-label="端末">
            {tablets.map(({ device, state }) => (
              <TabletRow
                key={device.id}
                device={device}
                state={state}
                calling={calling}
                primary={device.id === primaryTablet}
                onSound={() => setSounding(device.id)}
              />
            ))}
            {cameras.map((camera) => (
              <CameraRow
                key={camera.id}
                camera={camera}
                primary={camera.id === primaryCamera}
                full
                onOpen={() => onOpenCamera(camera.id)}
              />
            ))}
            {switches.map((item) => (
              <SwitchRow key={item.id} item={item} />
            ))}
          </LineList>
        </PageSection>
      )}

      <Presence>
        {soundDevice !== undefined && (
          <SoundDialog
            key={soundDevice.id}
            device={soundDevice}
            room={room}
            onClose={() => setSounding(null)}
          />
        )}
      </Presence>
    </>
  );
}
