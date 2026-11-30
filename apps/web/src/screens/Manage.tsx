import type { Camera, Device, Room } from "@comu/shared";
import { useId } from "react";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { PencilIcon, TabletIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Picture, type PictureKind } from "../ui/Picture";
import { Plate } from "../ui/Plate";
import { RoomPicture } from "../ui/RoomPicture";
import {
  CameraRows,
  camerasOf,
  DeviceRows,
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
 * 管理のタブ（管理者だけ）。部屋と端末（タブレット・カメラ）を、追加する・変える・削除する作業台。
 * 上に、絵の付いた大きな「追加」の札。下に、部屋ごとの面（絵・名札・その部屋の端末とカメラ）。
 * 様子（灯り・つながっているか）は、ホームと同じ言葉で出す。
 * その下に、家じゅうで同じになる物（ホームの画面・音）を変える札。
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
  const soundsHeadingId = useId();
  const homeHeadingId = useId();
  const quakeHeadingId = useId();
  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-2xl font-extrabold">部屋と端末の管理</h1>
        {rooms.length > 0 && (
          <p className="text-ink-soft">
            部屋が {rooms.length} つ、端末が {devices.length + cameras.length} 台あります
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        {/* 部屋がまだ無い時は、部屋を足すことが、いちばんしてほしい事 */}
        <AddTile
          picture="room-add"
          label="部屋を追加"
          detail="タブレットを置く部屋を足します"
          primary={rooms.length === 0}
          onClick={onAddRoom}
        />
        {rooms.length > 0 && (
          <AddTile
            picture="tablet-add"
            label="端末を追加"
            detail="タブレットか、Home Assistant の機器を足します"
            primary
            onClick={onAddDevice}
          />
        )}
      </div>

      {rooms.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-lg border-[0.12rem] border-line-strong border-dashed px-6 py-8 text-center text-ink-soft">
          {/* これから並ぶ部屋（まだ灯りの点いていない絵） */}
          <div aria-hidden="true" className="flex items-end gap-5 opacity-60">
            <RoomPicture name="キッチン" className="h-12 w-auto" />
            <RoomPicture name="リビング" className="h-14 w-auto" />
            <RoomPicture name="寝室" className="h-12 w-auto" />
          </div>
          <p>まだ部屋がありません。「部屋を追加」から、タブレットを置く部屋を登録します。</p>
        </div>
      ) : (
        <Stagger className="grid items-start gap-4 md:grid-cols-2">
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

      <section aria-labelledby={homeHeadingId} className="flex flex-col gap-3 pt-2">
        <h2 id={homeHeadingId} className="font-display text-xl font-extrabold">
          ホームの画面
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          <AddTile
            picture="board"
            label="ホームの配置を変える"
            detail="時計や天気予報を、つかんで動かします"
            onClick={onEditHomeLayout}
          />
          <AddTile
            picture="sky"
            label="天気・ニュース"
            detail="家のある所や、ニュースの分野を選びます"
            onClick={onEditHomeSettings}
          />
          <AddTile
            picture="photo"
            label="写真を入れる"
            detail="ホームに、順に出す写真を入れます"
            onClick={onEditHomePhotos}
          />
        </div>
      </section>

      <section aria-labelledby={quakeHeadingId} className="flex flex-col gap-3 pt-2">
        <h2 id={quakeHeadingId} className="font-display text-xl font-extrabold">
          地震の知らせ
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <AddTile
            picture="quake"
            label="地震の知らせを決める"
            detail="緊急地震速報を受けるか、鳴らす音を選びます"
            onClick={onEditQuakeSettings}
          />
        </div>
      </section>

      <section aria-labelledby={soundsHeadingId} className="flex flex-col gap-3 pt-2">
        <h2 id={soundsHeadingId} className="font-display text-xl font-extrabold">
          家の音
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <AddTile
            picture="bell"
            label="音を変える"
            detail="呼び出し音や、放送の始まりの音を入れ替えます"
            onClick={onEditSounds}
          />
          <AddTile
            picture="bell"
            label="効果音を入れる"
            detail="部屋のタブレットで鳴らす音（サウンドパネル）を、足したり外したりします"
            onClick={onEditSoundEffects}
          />
        </div>
      </section>
    </div>
  );
}

/** 大きな札（追加する・変える）。左に絵、右に名前と一言。押すと、台へ沈む。 */
function AddTile({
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
        "chunky flex min-h-touch-lg w-full items-center gap-3.5 rounded-lg p-2.5 pr-5 text-left [--depth:0.36rem] sm:gap-4",
        primary ? "tone-sun" : "tone-surface",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "flex shrink-0 items-center justify-center rounded-md px-3 py-2",
          primary ? "bg-surface/70" : "bg-well",
        )}
      >
        <Picture kind={picture} className="h-12 w-auto sm:h-14" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-display text-lg font-extrabold leading-snug sm:text-xl">{label}</span>
        <span className="text-sm leading-snug opacity-75">{detail}</span>
      </span>
    </button>
  );
}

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
    <section aria-labelledby={headingId} className={cx(CARD, "overflow-hidden")}>
      <div className="flex items-center gap-3 border-line border-b-[0.09rem] bg-well p-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <RoomWell
            room={room}
            lit={lit}
            className="h-12 w-14 bg-surface sm:h-14 sm:w-16"
            pictureClassName="h-9 w-auto sm:h-10"
          />
          <div className="flex min-w-0 flex-col items-start gap-0.5">
            <h2 id={headingId} className="max-w-full">
              <Plate lamp={ROOM_LAMP[reach]}>{room.name}</Plate>
            </h2>
            {devices.length > 0 && <ReachLine reach={reach} lost={lost} />}
          </div>
        </div>
        <Button
          variant="quiet"
          className="gap-1.5 px-4!"
          aria-label={`部屋「${room.name}」を変更`}
          onClick={() => onEditRoom(room)}
        >
          <PencilIcon className="size-5 shrink-0 max-sm:hidden" />
          変更
        </Button>
      </div>
      <div className="flex flex-col gap-2 p-3">
        {devices.length === 0 && cameras.length === 0 ? (
          <p className="flex items-center gap-3 rounded-md border-[0.12rem] border-line border-dashed px-3 py-2.5 text-sm text-ink-soft">
            <TabletIcon screen="unknown" className="size-7 shrink-0" />
            <span>この部屋には、まだ端末がありません。「端末を追加」から登録できます。</span>
          </p>
        ) : (
          <>
            {devices.length > 0 && (
              <DeviceRows devices={devices} presences={presences} onEditDevice={onEditDevice} />
            )}
            {cameras.length > 0 && <CameraRows cameras={cameras} onEditCamera={onEditCamera} />}
          </>
        )}
      </div>
    </section>
  );
}
