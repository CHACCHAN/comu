import type { Camera, Device, Room } from "@comu/shared";
import { type ReactNode, useId } from "react";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { CameraIcon, ChevronRightIcon, PencilIcon, PlusIcon, TabletIcon } from "../ui/icons";
import { ListRow } from "../ui/ListRow";
import { Item, Stagger } from "../ui/motion";
import { Picture, type PictureKind } from "../ui/Picture";
import { Plate } from "../ui/Plate";
import { RoomPicture } from "../ui/RoomPicture";
import {
  camerasOf,
  DeviceDetail,
  devicesOf,
  ReachLine,
  ROOM_LAMP,
  RoomWell,
  useRoomState,
} from "./room-parts";

type Props = {
  rooms: Room[];
  devices: Device[];
  cameras: Camera[];
  onAddRoom: () => void;
  onAddDevice: () => void;
  onEditRoom: (room: Room) => void;
  onEditDevice: (device: Device) => void;
  onEditCamera: (camera: Camera) => void;
  onEditSounds: () => void;
  onEditSoundEffects: () => void;
  onEditHomeLayout: () => void;
  onEditHomeSettings: () => void;
  onEditQuakeSettings: () => void;
  onEditHomePhotos: () => void;
};

/**
 * 管理（管理者だけ）。部屋と端末（タブレット・カメラ）を、追加する・変える・削除する作業台。
 * 上に、大きな「追加」のボタン 2 つ（端末を足すのが、この画面の主役）。下に、部屋ごとのカード
 * （絵・表札・その部屋の端末とカメラの行。どの行にも「変更」）。
 * その下に、家じゅうで同じになる物（ホームの画面・地震の知らせ・家の音）を、1 行ずつの大きな札で並べる。
 */
export function Manage({
  rooms,
  devices,
  cameras,
  onAddRoom,
  onAddDevice,
  onEditRoom,
  onEditDevice,
  onEditCamera,
  onEditSounds,
  onEditSoundEffects,
  onEditHomeLayout,
  onEditHomeSettings,
  onEditQuakeSettings,
  onEditHomePhotos,
}: Props) {
  const roomsHeadingId = useId();
  const deviceCount = devices.length + cameras.length;
  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-2xl font-extrabold leading-snug md:text-3xl md:leading-snug">
          部屋と端末の管理
        </h1>
        {rooms.length > 0 && (
          <p className="font-display font-extrabold text-ink-soft md:text-xl">
            部屋 {rooms.length} つ・端末 {deviceCount} 台
          </p>
        )}
      </header>

      <Stagger className="grid gap-4 sm:grid-cols-2 md:gap-5 large-text:grid-cols-1">
        {/* 部屋がまだ無い時は、部屋を足すことが、いちばんしてほしい事 */}
        <Item key="add-room" className="flex">
          <AddButton
            picture="room-add"
            label="部屋を追加"
            detail="タブレットを置く部屋"
            primary={rooms.length === 0}
            onClick={onAddRoom}
          />
        </Item>
        {rooms.length > 0 && (
          <Item key="add-device" className="flex">
            <AddButton
              picture="tablet-add"
              label="端末を追加"
              detail="タブレットや、ほかの機器"
              primary
              onClick={onAddDevice}
            />
          </Item>
        )}
      </Stagger>

      <section aria-labelledby={roomsHeadingId} className="flex flex-col gap-4">
        <SectionHeading id={roomsHeadingId}>部屋と端末</SectionHeading>
        {rooms.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-lg border-[0.14rem] border-line-strong border-dashed px-6 py-8 text-center text-ink-soft md:py-10">
            {/* これから並ぶ部屋（まだ灯りの点いていない絵） */}
            <div aria-hidden="true" className="flex items-end gap-5 opacity-70">
              <RoomPicture name="キッチン" className="h-14 w-auto md:h-16" />
              <RoomPicture name="リビング" className="h-16 w-auto md:h-20" />
              <RoomPicture name="寝室" className="h-14 w-auto md:h-16" />
            </div>
            <p className="font-display font-extrabold md:text-xl">まだ部屋がありません</p>
          </div>
        ) : (
          <Stagger className="grid items-start gap-5 lg:grid-cols-2 md:gap-6 large-text:grid-cols-1">
            {rooms.map((room) => (
              <Item key={room.id}>
                <RoomLedger
                  room={room}
                  devices={devicesOf(devices, room)}
                  cameras={camerasOf(cameras, room)}
                  onEditRoom={onEditRoom}
                  onEditDevice={onEditDevice}
                  onEditCamera={onEditCamera}
                />
              </Item>
            ))}
          </Stagger>
        )}
      </section>

      <SettingsGroup title="ホームの画面">
        <SettingRow
          picture="board"
          label="ホームの配置を変える"
          detail="時計や天気予報の場所"
          onClick={onEditHomeLayout}
        />
        <SettingRow
          picture="sky"
          label="天気・ニュース"
          detail="家のある所・ニュースの分野"
          onClick={onEditHomeSettings}
        />
        <SettingRow
          picture="photo"
          label="写真を入れる"
          detail="ホームに順に出す写真"
          onClick={onEditHomePhotos}
        />
      </SettingsGroup>

      <SettingsGroup title="地震の知らせ">
        <SettingRow
          picture="quake"
          label="地震の知らせを決める"
          detail="緊急地震速報・鳴らす音"
          onClick={onEditQuakeSettings}
        />
      </SettingsGroup>

      <SettingsGroup title="家の音">
        <SettingRow
          picture="bell"
          label="音を変える"
          detail="呼び出し音・放送の始まりの音"
          onClick={onEditSounds}
        />
        <SettingRow
          picture="bell"
          label="効果音を入れる"
          detail="タブレットで鳴らす音"
          onClick={onEditSoundEffects}
        />
      </SettingsGroup>
    </div>
  );
}

/** 段の見出し。左に、骨組みの色の短い棒。 */
function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="flex items-center gap-3 font-display text-xl font-extrabold leading-snug md:text-2xl"
    >
      <span aria-hidden="true" className="h-[1.1em] w-1.5 shrink-0 rounded-full bg-frame" />
      {children}
    </h2>
  );
}

/** 家じゅうで同じになる物の段。1 枚のカードに、1 行ずつの札を並べる。 */
function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <SectionHeading id={headingId}>{title}</SectionHeading>
      <div className={cx(CARD, "flex flex-col gap-2 p-2.5 md:gap-3 md:p-3")}>{children}</div>
    </section>
  );
}

/**
 * 大きな「追加」のボタン。左に絵の窓、中に名前と一言、右に「＋」。押すと、台へ沈む。
 * 端末を足すのが主役（はちみつ色）。部屋がまだ無い時は、部屋を足すのが主役。
 */
function AddButton({
  picture,
  label,
  detail,
  primary = false,
  onClick,
}: {
  picture: PictureKind;
  label: string;
  detail: string;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "chunky group flex min-h-touch-lg w-full items-center gap-3.5 rounded-lg p-2.5 pr-4 text-left [--depth:0.4rem] md:min-h-touch-xl md:gap-5 md:p-3.5 md:pr-6",
        primary ? "tone-sun" : "tone-surface",
      )}
    >
      {primary && <span aria-hidden="true" className="shine" />}
      <span
        aria-hidden="true"
        className={cx(
          "flex shrink-0 items-center justify-center rounded-md px-2.5 py-2 md:px-4 md:py-3",
          primary ? "bg-surface/70" : "bg-well",
        )}
      >
        <span className="flex transition-transform duration-300 ease-spring group-active:scale-90">
          <Picture kind={picture} className="h-10 w-auto md:h-16" />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-display text-xl font-extrabold leading-snug md:text-[1.75rem]">
          {label}
        </span>
        <span className="text-sm leading-snug opacity-80 md:text-lg">{detail}</span>
      </span>
      <span
        aria-hidden="true"
        className={cx(
          "flex size-11 shrink-0 items-center justify-center rounded-full md:size-14",
          primary ? "bg-on-sun text-sun" : "bg-frame text-on-frame",
        )}
      >
        <PlusIcon className="size-6 md:size-8" />
      </span>
    </button>
  );
}

/** 設定の 1 行（押すと、その設定のダイアログが開く）。左に絵、中に名前と一言、右に「変更」の印。 */
function SettingRow({
  picture,
  label,
  detail,
  onClick,
}: {
  picture: PictureKind;
  label: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable group flex min-h-touch-lg w-full items-center gap-3.5 rounded-md bg-well p-2 pr-3 text-left hover:bg-frame-wash md:min-h-touch-xl md:gap-5 md:p-2.5 md:pr-4"
    >
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-sm bg-surface px-2.5 py-2 md:px-3"
      >
        <Picture kind={picture} className="h-10 w-auto md:h-12" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-display text-lg font-extrabold leading-snug md:text-2xl md:leading-snug">
          {label}
        </span>
        <span className="text-sm leading-snug text-ink-soft md:text-lg">{detail}</span>
      </span>
      {/* 「変更」は、行の全体が押せることを、言葉でも言う（読み上げは、行の名前で足りる） */}
      <span
        aria-hidden="true"
        className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border-[0.12rem] border-line-strong bg-surface pr-2.5 pl-4 font-display font-extrabold text-frame-ink md:min-h-14 md:pr-3 md:pl-5 md:text-lg"
      >
        変更
        <ChevronRightIcon className="size-5 transition-transform duration-300 ease-spring group-active:translate-x-1 md:size-6" />
      </span>
    </button>
  );
}

/** 1 つの部屋のカード。上に絵と表札と「変更」、下に、その部屋の端末とカメラの行。 */
function RoomLedger({
  room,
  devices,
  cameras,
  onEditRoom,
  onEditDevice,
  onEditCamera,
}: {
  room: Room;
  devices: Device[];
  cameras: Camera[];
  onEditRoom: (room: Room) => void;
  onEditDevice: (device: Device) => void;
  onEditCamera: (camera: Camera) => void;
}) {
  const headingId = useId();
  const { reach, presences, lost } = useRoomState(devices);
  const lit = reach === "online";

  return (
    <section aria-labelledby={headingId} className={cx(CARD, "flex flex-col gap-3 p-3 md:p-4")}>
      <div className="flex items-center gap-3 md:gap-4">
        <RoomWell
          room={room}
          lit={lit}
          className="h-16 w-20 bg-well md:h-20 md:w-24"
          pictureClassName="h-11 w-auto md:h-14"
        />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <h3 id={headingId} className="max-w-full">
            <Plate size="lg" lamp={ROOM_LAMP[reach]}>
              {room.name}
            </Plate>
          </h3>
          {devices.length > 0 && <ReachLine reach={reach} lost={lost} className="md:text-base" />}
        </div>
        <EditButton label={`部屋「${room.name}」を変更`} onClick={() => onEditRoom(room)} />
      </div>
      {devices.length === 0 && cameras.length === 0 ? (
        <p className="flex min-h-16 items-center gap-3 rounded-md border-[0.14rem] border-line border-dashed px-4 py-2.5 text-ink-soft md:text-lg">
          <TabletIcon screen="unknown" className="size-8 shrink-0" />
          <span>この部屋には、まだ端末がありません。</span>
        </p>
      ) : (
        <>
          {devices.length > 0 && (
            <Stagger as="ul" className="flex flex-col gap-2">
              {devices.map((device, index) => {
                const presence = presences[index] ?? "unknown";
                return (
                  <ListRow
                    key={device.id}
                    icon={
                      <TabletIcon
                        className={cx(
                          "size-8 shrink-0 transition-colors duration-500",
                          presence === "online" ? "text-ink" : "text-ink-soft",
                        )}
                        screen={
                          presence === "online" ? "lit" : presence === "offline" ? "off" : "unknown"
                        }
                      />
                    }
                    title={device.name}
                    detail={<DeviceDetail device={device} presence={presence} />}
                    badge={
                      // ひとりでに通話が始まる端末が分かるようにする
                      device.autoAnswer && (
                        <span className="rounded-sm border-[0.12rem] border-lamp bg-lamp-wash px-2.5 py-0.5 font-display text-sm font-extrabold md:text-base">
                          自動で出る
                        </span>
                      )
                    }
                    action={
                      <EditButton
                        label={`端末「${device.name}」を変更`}
                        onClick={() => onEditDevice(device)}
                      />
                    }
                  />
                );
              })}
            </Stagger>
          )}
          {cameras.length > 0 && (
            <Stagger as="ul" aria-label="カメラ" className="flex flex-col gap-2">
              {cameras.map((camera) => (
                <ListRow
                  key={camera.id}
                  icon={
                    <CameraIcon
                      off={!camera.available}
                      className={cx(
                        "size-8 shrink-0",
                        camera.available ? "text-ink" : "text-ink-soft",
                      )}
                    />
                  }
                  title={camera.name}
                  detail={`${camera.entityId}${camera.available ? "" : "・いまは映せません"}`}
                  action={
                    <EditButton
                      label={`カメラ「${camera.name}」を変更`}
                      onClick={() => onEditCamera(camera)}
                    />
                  }
                />
              ))}
            </Stagger>
          )}
        </>
      )}
    </section>
  );
}

/** 行の端の「変更」。印と言葉。読み上げの名前は、何を変えるか（`label`）。 */
function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      variant="secondary"
      className="shrink-0 gap-1.5 px-4! md:px-5!"
      aria-label={label}
      onClick={onClick}
    >
      {/* スマホでは、言葉だけにして、名前の幅を空ける */}
      <PencilIcon className="size-5 shrink-0 max-sm:hidden md:size-6" />
      変更
    </Button>
  );
}
