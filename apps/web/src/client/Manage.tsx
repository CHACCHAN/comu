import type { Camera, Car, Device, Room, Switch } from "@comu/shared";
import { useRoomImage } from "../queries";
import { CAR_LAMP, carSinceShort, carWordOf } from "../screens/car";
import { switchStateOf, switchWordOf } from "../screens/room/switch-state";
import { STATUS_WORDS, SWITCH_WORDS } from "../status-words";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { CameraIcon, LightIcon, PlusIcon, PowerIcon } from "../ui/icons";
import { LineList, LineRow } from "../ui/LineList";
import { RoomThumb } from "../ui/RoomPhoto";
import { StatusLamp, StatusWord } from "../ui/Status";
import { PageActions, PageCard, PageGrid, PageNote, PageSection, TextAction } from "../ui/WebPage";
import { camerasOf, DeviceDetail, devicesOf, ReachLine, useRoomState } from "./manage-parts";

type Props = {
  rooms: Room[];
  devices: Device[];
  cameras: Camera[];
  switches: Switch[];
  /** 車の様子。api が絵の特徴を取れない時（モデルが入っていない）は、渡さない（段ごと出さない）。 */
  car?: Car;
  onAddRoom: () => void;
  onAddDevice: () => void;
  onEditRoom: (room: Room) => void;
  onEditDevice: (device: Device) => void;
  onEditCamera: (camera: Camera) => void;
  onEditSwitch: (item: Switch) => void;
  onEditSounds: () => void;
  onEditSoundEffects: () => void;
  onEditHomeLayout: () => void;
  onEditHomeSettings: () => void;
  onEditQuakeSettings: () => void;
  onEditHomePhotos: () => void;
  onEditCar: () => void;
};

/**
 * 管理（管理者だけ。「設定」の面の中）。部屋と端末（タブレット・カメラ・照明・スイッチ）を、追加する・変える・削除する作業台。
 * ほかの面と同じ、段（見出しが外の、行のまとまり。iOS の「設定」の形）で組む:
 *   段「部屋と端末の管理」 … 見出しの右に「端末を追加」（主役。部屋がまだ無い時は、「部屋を追加」が主役）と「部屋を追加」
 *   部屋ごとの段           … 部屋の名前・字だけの「変更」・つながるかの 1 言。その下に、端末・カメラ・照明とスイッチの行（押すと、変える画面が開く）
 *   家じゅうで同じ物の段   … キオスクのホーム・地震の知らせ・家の音・車（行を押すと、その設定の画面が開く。車は、api が絵の特徴を取れる時だけ）
 *   「キオスクのホーム」は、壁のタブレット（`/kiosk`）のホームの事。この「設定」のある、クライアントのホームと取り違えないように、名前に「キオスク」と書く
 * スマホは 1 列。広い画面は、段を 2 列に並べる。
 */
export function Manage({
  rooms,
  devices,
  cameras,
  switches,
  car,
  onAddRoom,
  onAddDevice,
  onEditRoom,
  onEditDevice,
  onEditCamera,
  onEditSwitch,
  onEditSounds,
  onEditSoundEffects,
  onEditHomeLayout,
  onEditHomeSettings,
  onEditQuakeSettings,
  onEditHomePhotos,
  onEditCar,
}: Props) {
  return (
    <>
      <PageSection
        title="部屋と端末の管理"
        aside={
          <PageActions>
            {rooms.length > 0 && (
              <Button variant="primary" onClick={onAddDevice}>
                <PlusIcon />
                端末を追加
              </Button>
            )}
            {/* 部屋がまだ無い時は、部屋を足すことが、いちばんしてほしい事 */}
            <Button variant={rooms.length === 0 ? "primary" : "secondary"} onClick={onAddRoom}>
              <PlusIcon />
              部屋を追加
            </Button>
          </PageActions>
        }
      >
        {rooms.length === 0 && <EmptyState title="まだ部屋がありません" />}
      </PageSection>

      {rooms.length > 0 && (
        <PageGrid>
          {rooms.map((room) => (
            <RoomLedger
              key={room.id}
              room={room}
              devices={devicesOf(devices, room)}
              cameras={camerasOf(cameras, room)}
              switches={switches.filter((item) => item.roomId === room.id)}
              onEditRoom={onEditRoom}
              onEditDevice={onEditDevice}
              onEditCamera={onEditCamera}
              onEditSwitch={onEditSwitch}
            />
          ))}
        </PageGrid>
      )}

      <PageGrid>
        <PageSection title="キオスクのホーム">
          <LineList>
            <LineRow key="layout" title="配置を変える" onOpen={onEditHomeLayout} />
            <LineRow key="weather" title="天気・ニュース" onOpen={onEditHomeSettings} />
            <LineRow key="photos" title="写真を入れる" onOpen={onEditHomePhotos} />
          </LineList>
        </PageSection>
        <PageSection title="地震の知らせ">
          <LineList>
            <LineRow key="quake" title="地震の知らせを決める" onOpen={onEditQuakeSettings} />
          </LineList>
        </PageSection>
        <PageSection title="家の音">
          <LineList>
            <LineRow key="sounds" title="音を変える" onOpen={onEditSounds} />
            <LineRow key="effects" title="効果音を入れる" onOpen={onEditSoundEffects} />
          </LineList>
        </PageSection>
        {car && (
          <PageSection title="車">
            <LineList>
              <LineRow
                key="car"
                title="車を見るカメラ"
                off={!car.watching}
                onOpen={onEditCar}
                detail={
                  car.watching ? (
                    <>
                      <StatusWord id={car.state}>
                        <StatusLamp state={CAR_LAMP[car.state]} />
                        車は、{carWordOf(car.state)}
                      </StatusWord>
                      <span className="text-ink-soft">{carSinceShort(car)}</span>
                    </>
                  ) : (
                    "まだ見張っていません"
                  )
                }
              />
            </LineList>
          </PageSection>
        )}
      </PageGrid>
    </>
  );
}

/**
 * 1 つの部屋の段。上に、部屋の名前・「変更」・つながるかの 1 言。
 * 下に、その部屋の端末・カメラ・照明とスイッチの行（1 つの一覧。押すと、変える画面が開く）。
 */
function RoomLedger({
  room,
  devices,
  cameras,
  switches,
  onEditRoom,
  onEditDevice,
  onEditCamera,
  onEditSwitch,
}: {
  room: Room;
  devices: Device[];
  cameras: Camera[];
  switches: Switch[];
  onEditRoom: (room: Room) => void;
  onEditDevice: (device: Device) => void;
  onEditCamera: (camera: Camera) => void;
  onEditSwitch: (item: Switch) => void;
}) {
  const { reach, presences, lost } = useRoomState(devices);
  const image = useRoomImage(room);
  return (
    <PageSection
      title={room.name}
      note={devices.length > 0 && <ReachLine reach={reach} lost={lost} />}
      picture={image && <RoomThumb src={image} />}
      aside={
        <TextAction aria-label={`部屋「${room.name}」を変更`} onClick={() => onEditRoom(room)}>
          変更
        </TextAction>
      }
    >
      {devices.length + cameras.length + switches.length === 0 ? (
        <PageCard>
          <PageNote>この部屋には、まだ端末がありません。</PageNote>
        </PageCard>
      ) : (
        <LineList>
          {devices.map((device, index) => {
            const presence = presences[index] ?? "unknown";
            return (
              <LineRow
                key={device.id}
                off={presence !== "online"}
                label={`端末「${device.name}」を変更`}
                onOpen={() => onEditDevice(device)}
                title={device.name}
                detail={<DeviceDetail device={device} presence={presence} />}
              />
            );
          })}
          {cameras.map((camera) => (
            <LineRow
              key={camera.id}
              off={!camera.available}
              label={`カメラ「${camera.name}」を変更`}
              onOpen={() => onEditCamera(camera)}
              title={camera.name}
              detail={
                <StatusWord id={camera.available ? "on" : "off"}>
                  <CameraIcon className="size-5 shrink-0" />
                  {camera.available ? STATUS_WORDS.watchable : STATUS_WORDS.unwatchable}
                  {/* Home Assistant のどのカメラかは、目には出さない（選ぶ所は「変更」の中）。読み上げと e2e のために残す */}
                  <span className="sr-only">{camera.entityId}</span>
                </StatusWord>
              }
            />
          ))}
          {switches.map((item) => (
            <SwitchLedgerRow key={item.id} item={item} onEdit={() => onEditSwitch(item)} />
          ))}
        </LineList>
      )}
    </PageSection>
  );
}

/**
 * 照明・スイッチの行（管理の部屋の段）。名前と、いまの様子（点いているか・使えないか）。押すと「照明の変更」が開く。
 * HA のどの物かは、目には出さない（読み上げと e2e のために残す。カメラの行と同じ）。
 */
function SwitchLedgerRow({ item, onEdit }: { item: Switch; onEdit: () => void }) {
  // 管理の行は、合図が切れていても、最後に取れた様子のまま出す（端末の行の「分からない」は、別の段が言う）
  const state = switchStateOf(item, false);
  const Icon = item.kind === "light" ? LightIcon : PowerIcon;
  return (
    <LineRow
      off={state.kind === "unavailable"}
      label={`${SWITCH_WORDS[item.kind].noun}「${item.name}」を変更`}
      onOpen={onEdit}
      title={item.name}
      detail={
        <StatusWord id={state.kind}>
          <Icon className="size-5 shrink-0" />
          {switchWordOf(item, state)}
          <span className="sr-only">{item.entityId}</span>
        </StatusWord>
      }
    />
  );
}
