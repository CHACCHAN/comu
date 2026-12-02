import type { Camera, Device, Room } from "@comu/shared";
import { useState } from "react";
import type { useStartCall } from "../../calls/CallProvider";
import { errorMessage } from "../../messages";
import { useConnectionLost, usePresence } from "../../realtime/RealtimeProvider";
import { Button, buttonClass } from "../../ui/Button";
import { cx } from "../../ui/cx";
import { EmptyState } from "../../ui/EmptyState";
import { ChevronLeftIcon, MegaphoneIcon, PhoneIcon } from "../../ui/icons";
import { Item, Presence, Stagger } from "../../ui/motion";
import { Notice } from "../../ui/Notice";
import { Plate } from "../../ui/Plate";
import { RoomPicture } from "../../ui/RoomPicture";
import { NowPill } from "../NowPanel";
import { useActivity } from "../OngoingCalls";
import { CameraCard } from "./CameraCard";
import { roomPlanOf } from "./room-plan";
import { SoundDialog } from "./SoundDialog";
import { TabletCard } from "./TabletCard";

/**
 * キオスクの、1 つの部屋の面（のれん＋まど）。クライアントの部屋の面は、別（`client/ClientRoom.tsx`。細い線の一覧）。
 *上に部屋の表札と、端末の数。その下に、端末ごとの大きなカード
 * （タブレットは「呼ぶ」「音」、カメラは「映す」）。下の帯に「放送・まとめて呼ぶ」と、いまの様子。
 * カードは、1 枚なら横に広く、2 枚なら横に並べ、もっと多ければます目に並べて、縦に送る（スマホでは縦に積む）。
 * この画面のタブレット自身は、先頭に置く。
 * 黄の主役は、1 つの面に 1 つ: 呼べるタブレットが 1 台だけなら、その「呼ぶ」。何台もあれば、見出しの
 * 「<部屋> を呼ぶ」（部屋のタブレットの全部が鳴る）で、カードの「呼ぶ」は白。タブレットが無ければ、カメラの「映す」。
 */
export function RoomScreen({
  room,
  devices,
  cameras,
  selfDeviceId,
  calling,
  onOpenCamera,
  onBroadcast,
  onBack,
}: {
  room: Room;
  /** その部屋のタブレット。 */
  devices: Device[];
  /** その部屋のカメラ。 */
  cameras: Camera[];
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  onOpenCamera: (cameraId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
  /** 部屋の一覧へ戻る。部屋の一覧の面がある時だけ渡す（レールに部屋が並ぶ画面では、渡さない）。 */
  onBack?: () => void;
}) {
  const presenceOf = usePresence();
  const activityOf = useActivity();
  const lost = useConnectionLost();
  const [sounding, setSounding] = useState<string | null>(null);

  // 並べ方と主役（黄）・息をする灯りは、クライアントの部屋の面と同じ決め方
  const {
    tablets,
    roomCall,
    primaryTablet: honeyTablet,
    primaryCamera: honeyCamera,
    lampTablet: breatheTablet,
    lampCamera: breatheCamera,
  } = roomPlanOf({ devices, cameras, selfDeviceId, presenceOf, activityOf, lost });

  const total = tablets.length + cameras.length;
  const wide = total === 1;
  const soundDevice = devices.find((device) => device.id === sounding);
  const roomWhere = `room:${room.id}`;
  const roomPending = calling.pending === roomWhere;
  const roomFailure = calling.failure?.where === roomWhere ? calling.failure.error : null;

  return (
    // 広い画面では、見えている高さいっぱいにして、下の帯を下の端に置く（中身の上下の余白の分を引く）
    <div className="flex flex-col gap-5 md:min-h-[calc(100dvh-3rem)] md:gap-6">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {onBack !== undefined && (
          <button
            type="button"
            onClick={onBack}
            aria-label="部屋の一覧に戻る"
            className={cx(buttonClass({ variant: "quiet" }), "gap-1 pl-3!")}
          >
            <ChevronLeftIcon className="size-6 shrink-0" />
            部屋
          </button>
        )}
        <h1 className="min-w-0 max-w-full">
          <Plate size="hero" className="text-2xl! md:text-3xl!">
            {room.name}
          </Plate>
        </h1>
        {roomCall && (
          <Button
            variant="primary"
            size="big"
            shine
            className="w-full md:ml-auto md:w-auto"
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
            {!roomPending && <PhoneIcon />}
            {roomPending ? "呼んでいます" : `${room.name} を呼ぶ`}
          </Button>
        )}
      </header>
      {roomFailure !== null && <Notice tone="danger">{errorMessage(roomFailure)}</Notice>}

      {total === 0 ? (
        <EmptyState
          title="この部屋には、まだ端末がありません"
          picture={<RoomPicture name={room.name} lit className="h-20 w-25" />}
        />
      ) : (
        <Stagger
          as="ul"
          aria-label="端末"
          className={cx(
            "grid grid-cols-1 items-stretch gap-4 md:gap-6",
            !wide && "lg:grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]",
          )}
        >
          {tablets.map(({ device, state }) => (
            <Item as="li" key={device.id} className="flex flex-col">
              <TabletCard
                device={device}
                room={room}
                state={state}
                calling={calling}
                honey={device.id === honeyTablet}
                breathe={device.id === breatheTablet}
                wide={wide}
                onSound={() => setSounding(device.id)}
              />
            </Item>
          ))}
          {cameras.map((camera) => (
            <Item as="li" key={camera.id} className="flex flex-col">
              <CameraCard
                camera={camera}
                honey={camera.id === honeyCamera}
                breathe={camera.id === breatheCamera}
                wide={wide}
                onOpen={() => onOpenCamera(camera.id)}
              />
            </Item>
          ))}
        </Stagger>
      )}

      {/*
        下の帯。広い画面では、送っても下に付いたまま（下の余白の所も、地の色でふさぐ）。
        文字サイズ「大」では、帯が 2 段になってカードを隠すので、付けたままにしない
      */}
      <div className="z-10 mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-line border-t-[0.09rem] bg-ground pt-4 md:sticky md:bottom-0 md:pb-1 large-text:static! md:after:absolute md:after:inset-x-0 md:after:top-full md:after:h-6 md:after:bg-ground">
        {onBroadcast && (
          // 黄の塗りは、この面の主役の「呼ぶ」だけ。放送は、白いボタン
          <Button size="lg" className="w-full md:w-auto" onClick={onBroadcast}>
            <MegaphoneIcon className="size-7 shrink-0" />
            放送・まとめて呼ぶ
          </Button>
        )}
        <div className="w-full min-w-0 md:ml-auto md:w-auto">
          <NowPill calling={calling} />
        </div>
      </div>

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
    </div>
  );
}
