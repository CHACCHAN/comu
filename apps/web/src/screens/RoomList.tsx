import type { Camera, Device, Room } from "@comu/shared";
import { useId, useState } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { useCameras } from "../queries";
import { usePresence } from "../realtime/RealtimeProvider";
import { Item, Presence, Stagger } from "../ui/motion";
import { Plate } from "../ui/Plate";
import { Tile } from "../ui/Tile";
import {
  CameraDetail,
  camerasOf,
  DeviceDetail,
  DeviceWell,
  devicesOf,
  ROOM_LAMP,
  useRoomState,
} from "./room-parts";
import { TabletDialog } from "./TabletDialog";
import { WatchCameraDialog } from "./WatchCamera";

type Props = {
  rooms: Room[];
  devices: Device[];
  /** この画面を出しているタブレット自身。一覧の中で印を付ける。 */
  selfDeviceId?: string;
  /** 渡すと、開いたタブレットに「呼び出す」と「音を鳴らす」が出る。 */
  calling?: ReturnType<typeof useStartCall>;
  /** 管理者か。端末の無い部屋に、登録の入口を案内する。 */
  canManage?: boolean;
};

/** 開いている物（タブレットか、カメラ）。 */
type Opened = { kind: "tablet" | "camera"; id: string };

/**
 * 部屋ごとの段。見出し（部屋の表札）の下に、その部屋の端末（タブレット・カメラ）のタイルが並ぶ
 * （Google Home のアプリのように、部屋の中に機器がある並び。利用者が決めた）。
 * タイルは、絵・名前・いまの様子だけを載せ、押すと、その端末が開く（タブレットは「呼び出す」「音を鳴らす」、
 * カメラは映像と首振り）。部屋や端末が増えた・減った時は、跳ねて出て、残りが空いた所へ滑る。
 */
export function RoomList({ rooms, devices, selfDeviceId, calling, canManage = false }: Props) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const cameras = useCameras().data ?? [];
  const close = () => setOpened(null);

  // 開いている間に消えた物は、閉じる
  const tablet =
    opened?.kind === "tablet" ? devices.find((device) => device.id === opened.id) : undefined;
  const camera =
    opened?.kind === "camera" ? cameras.find((item) => item.id === opened.id) : undefined;
  const roomOf = (roomId: string) => rooms.find((room) => room.id === roomId);
  const tabletRoom = tablet && roomOf(tablet.roomId);
  const cameraRoom = camera && roomOf(camera.roomId);

  return (
    <>
      <Stagger className="flex flex-col gap-6 sm:gap-7">
        {rooms.map((room) => (
          <Item key={room.id}>
            <RoomSection
              room={room}
              devices={devicesOf(devices, room)}
              cameras={camerasOf(cameras, room)}
              selfDeviceId={selfDeviceId}
              canManage={canManage}
              onOpen={setOpened}
            />
          </Item>
        ))}
      </Stagger>
      <Presence>
        {tablet !== undefined && tabletRoom !== undefined && (
          <TabletDialog
            key={tablet.id}
            device={tablet}
            room={tabletRoom}
            selfDeviceId={selfDeviceId}
            calling={calling}
            onClose={close}
          />
        )}
        {camera !== undefined && cameraRoom !== undefined && (
          <WatchCameraDialog key={camera.id} camera={camera} room={cameraRoom} onClose={close} />
        )}
      </Presence>
    </>
  );
}

/** 1 つの部屋の段。表札と、横に引いた線の下に、端末のタイル（狭い画面でも 2 枚ずつ）。 */
function RoomSection({
  room,
  devices,
  cameras,
  selfDeviceId,
  canManage,
  onOpen,
}: {
  room: Room;
  devices: Device[];
  cameras: Camera[];
  selfDeviceId?: string;
  canManage: boolean;
  onOpen: (opened: Opened) => void;
}) {
  const headingId = useId();
  const { reach } = useRoomState(devices, selfDeviceId);
  const presenceOf = usePresence();
  const empty = devices.length === 0 && cameras.length === 0;
  // この画面のタブレット自身は、その部屋の先頭に置く
  const tablets = [...devices].sort(
    (a, b) => Number(b.id === selfDeviceId) - Number(a.id === selfDeviceId),
  );

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <h2 id={headingId} className="min-w-0 max-w-full">
          <Plate lamp={ROOM_LAMP[reach]} className="text-lg! sm:text-xl!">
            {room.name}
          </Plate>
        </h2>
        <span aria-hidden="true" className="h-[0.15rem] min-w-8 flex-1 rounded-full bg-line" />
      </div>
      {empty ? (
        <p className="rounded-md border-[0.12rem] border-line border-dashed px-4 py-3 text-sm text-ink-soft">
          この部屋には、まだ端末がありません。
          {canManage && "「管理」のタブで、端末を追加できます。"}
        </p>
      ) : (
        <Stagger className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] sm:gap-4">
          {tablets.map((device) => {
            const presence = presenceOf(device.id);
            const self = device.id === selfDeviceId;
            return (
              <Item key={device.id} className="flex">
                <Tile
                  label={`タブレット「${device.name}」を開く`}
                  current={self}
                  onOpen={() => onOpen({ kind: "tablet", id: device.id })}
                  picture={
                    <DeviceWell
                      kind="tablet"
                      lit={presence === "online"}
                      className="h-14 w-16 sm:h-16 sm:w-20"
                      pictureClassName="h-10 w-auto sm:h-12"
                    />
                  }
                  title={<DeviceName name={device.name} self={self} />}
                  status={
                    <span className="block text-sm leading-6 text-ink-soft">
                      <DeviceDetail device={device} presence={presence} />
                    </span>
                  }
                />
              </Item>
            );
          })}
          {cameras.map((camera) => (
            <Item key={camera.id} className="flex">
              <Tile
                label={`カメラ「${camera.name}」を開く`}
                onOpen={() => onOpen({ kind: "camera", id: camera.id })}
                picture={
                  <DeviceWell
                    kind="camera"
                    lit={camera.available}
                    className="h-14 w-16 sm:h-16 sm:w-20"
                    pictureClassName="h-10 w-auto sm:h-12"
                  />
                }
                title={<DeviceName name={camera.name} />}
                status={
                  <span className="block text-sm leading-6 text-ink-soft">
                    <CameraDetail camera={camera} />
                  </span>
                }
              />
            </Item>
          ))}
        </Stagger>
      )}
    </section>
  );
}

/** タイルの名前。この画面を出しているタブレットには「この端末」を添える。 */
function DeviceName({ name, self = false }: { name: string; self?: boolean }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="break-words font-display text-base font-extrabold leading-snug sm:text-lg">
        {name}
      </span>
      {self && (
        <span className="rounded-full bg-blue px-2.5 py-0.5 font-display text-sm font-extrabold text-on-blue">
          この端末
        </span>
      )}
    </span>
  );
}
