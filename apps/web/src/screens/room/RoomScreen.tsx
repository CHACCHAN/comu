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
import { SoundDialog } from "./SoundDialog";
import { TabletCard } from "./TabletCard";
import { tabletStateOf } from "./tablet-state";

/**
 * 1 つの部屋の面（のれん＋まど）。上に部屋の表札と、端末の数。その下に、端末ごとの大きなカード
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
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  canManage: boolean;
  onOpenCamera: (cameraId: string) => void;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない。 */
  onBroadcast?: () => void;
  /** 狭い画面で、部屋の一覧へ戻る（広い画面では、左のレールに部屋が並ぶので出さない）。 */
  onBack?: () => void;
}) {
  const presenceOf = usePresence();
  const activityOf = useActivity();
  const lost = useConnectionLost();
  const [sounding, setSounding] = useState<string | null>(null);

  // この画面のタブレット自身を先頭に（並び替えは安定なので、ほかは元の順のまま）
  const tablets = [...devices]
    .sort((a, b) => Number(b.id === selfDeviceId) - Number(a.id === selfDeviceId))
    .map((device) => ({
      device,
      state: tabletStateOf({
        self: device.id === selfDeviceId,
        presence: presenceOf(device.id),
        activity: activityOf(device.id),
        lost,
      }),
    }));
  const callable = tablets.filter((tablet) => tablet.state.kind === "callable");
  const roomCall = callable.length >= 2;
  const honeyTablet = callable.length === 1 ? callable[0]?.device.id : undefined;
  // タブレットの無い部屋では、映せる最初のカメラの「映す」が主役
  const firstAvailable = cameras.find((camera) => camera.available)?.id;
  const honeyCamera = devices.length === 0 ? firstAvailable : undefined;
  // 息をする灯りは 1 つだけ: 呼べる最初のタブレット。無ければ、映せる最初のカメラ
  const breatheTablet = callable[0]?.device.id;
  const breatheCamera = breatheTablet === undefined ? firstAvailable : undefined;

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
            className={cx(buttonClass({ variant: "quiet" }), "gap-1 pl-3! md:hidden")}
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
        {total > 0 && (
          <p className="text-lg font-bold text-ink-soft md:text-xl">
            {countText(tablets.length, cameras.length)}
          </p>
        )}
        {roomCall && (
          <Button
            variant="primary"
            size="xl"
            shine
            className="px-8! max-md:w-full md:ml-auto"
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
            {!roomPending && <PhoneIcon className="size-10 shrink-0" />}
            {roomPending ? "呼んでいます" : `${room.name} を呼ぶ`}
          </Button>
        )}
      </header>
      {roomFailure !== null && <Notice tone="danger">{errorMessage(roomFailure)}</Notice>}

      {total === 0 ? (
        <EmptyState
          title="この部屋には、まだ端末がありません"
          picture={<RoomPicture name={room.name} lit className="h-20 w-25" />}
        >
          {canManage ? "管理で、端末を追加できます" : undefined}
        </EmptyState>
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
          <button
            type="button"
            onClick={onBroadcast}
            className={cx(
              buttonClass({ size: "lg" }),
              // はちみつの縁取り（黄の塗りは、この面の主役の「呼ぶ」だけ）
              "px-7! text-xl! max-md:w-full [--edge:var(--color-sun-deep)] [--face-low:var(--color-sun-wash)] [--face:var(--color-sun-wash)] [--ledge:var(--color-sun-deep)]",
            )}
          >
            <MegaphoneIcon className="size-9 shrink-0" />
            放送・まとめて呼ぶ
          </button>
        )}
        <div className="min-w-0 max-md:w-full md:ml-auto">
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

/** 「タブレット 1・カメラ 1」。無い物は言わない。 */
function countText(tablets: number, cameras: number): string {
  return [tablets > 0 && `タブレット ${tablets}`, cameras > 0 && `カメラ ${cameras}`]
    .filter(Boolean)
    .join("・");
}
