import type { Camera, Device, Room, UserPrincipal } from "@comu/shared";
import { useState } from "react";
import { useCallView, useStartCall } from "../calls/CallProvider";
import { StartCallDialog } from "../calls/StartCallDialog";
import { AddDeviceDialog } from "../manage/AddDeviceDialog";
import { CameraDialog } from "../manage/CameraDialog";
import { DeviceDialog } from "../manage/DeviceDialog";
import { HomeLayoutDialog } from "../manage/HomeLayoutDialog";
import { HomePhotosDialog } from "../manage/HomePhotosDialog";
import { HomeSettingsDialog } from "../manage/HomeSettingsDialog";
import { QuakeSettingsDialog } from "../manage/QuakeSettingsDialog";
import { RoomDialog } from "../manage/RoomDialog";
import { SoundEffectsDialog } from "../manage/SoundEffectsDialog";
import { SoundsDialog } from "../manage/SoundsDialog";
import { errorMessage } from "../messages";
import { useCameras, useDevices, useHome, useLogout, useRooms } from "../queries";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { LogoutIcon, PlusIcon } from "../ui/icons";
import { Presence } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { AppShell } from "../ui/Shell";
import { useTapSound } from "../ui/use-tap-sound";
import { useRoomy } from "../ui/use-wide";
import { HomeBoard } from "./home/HomeBoard";
import { Lists } from "./Lists";
import { Manage } from "./Manage";
import { MoreDialog } from "./MoreDialog";
import { NavRail, NavTabs } from "./Navigation";
import { PeopleTab, useOnlinePeopleCount } from "./PeopleList";
import { placeKey, useRememberedPlace } from "./place";
import { CameraScreen } from "./room/CameraScreen";
import { RoomIndex } from "./room/RoomIndex";
import { RoomScreen } from "./room/RoomScreen";

type Open =
  | { kind: "add-room" }
  | { kind: "edit-room"; room: Room }
  | { kind: "add-device" }
  | { kind: "edit-device"; device: Device }
  | { kind: "edit-camera"; camera: Camera }
  | { kind: "sounds" }
  | { kind: "sound-effects" }
  | { kind: "home-layout" }
  | { kind: "home-settings" }
  | { kind: "quake-settings" }
  | { kind: "home-photos" }
  | { kind: "start-call" }
  | { kind: "more" };

/**
 * ログインした利用者の画面（のれん＋まど）。左のレール（スマホでは下のタブ）で行き先を選ぶ:
 *   ホーム … 家の入口の画面（時計・天気予報・ニュース・写真・いまの様子）。広い画面では、送らずに全部が見える
 *   部屋   … 1 部屋ずつ。大きなカードの上で、そのまま呼ぶ・タブレットで音を鳴らす・映す
 *   人     … いま comu を開いている、ほかの人（押して呼び出す）
 *   管理   … 部屋と端末（タブレット・カメラ）・ホームの画面・家の音・効果音を、変える（管理者だけ）
 *   その他 … 文字サイズ・画面の色（自動・明・暗）・ログアウト
 */
export function UserHome({ user }: { user: UserPrincipal }) {
  const logout = useLogout();
  const calling = useStartCall();
  const roomy = useRoomy();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  // ダイアログに渡す一覧（行き先の中身と同じ問い合わせ。まだ取れていない間は、ダイアログも開かない）
  const roomsQuery = useRooms();
  const rooms = roomsQuery.data ?? [];
  const devices = useDevices().data ?? [];
  const cameras = useCameras().data ?? [];
  const home = useHome().data;
  const online = useOnlinePeopleCount(user.userId);
  // 管理は、管理者にだけある。消えた部屋は、ホームに戻す（一覧が取れるまでは、そのまま待つ）
  const [place, setPlace] = useRememberedPlace(
    (p) =>
      (p.kind !== "manage" || user.isAdmin) &&
      (p.kind !== "room" ||
        roomsQuery.data === undefined ||
        rooms.some((room) => room.id === p.roomId)),
  );
  // 押した時の音（通話の間は、マイクが拾うので鳴らさない）
  useTapSound(useCallView().screen === "none");
  const broadcast =
    devices.length > 0
      ? () => {
          calling.clearFailure();
          setOpen({ kind: "start-call" });
        }
      : undefined;
  // ホームは、広い画面では、見えている広さにぴったり収める
  const fit = place.kind === "home" && roomy;
  const nav = {
    place,
    onChoose: setPlace,
    online,
    canManage: user.isAdmin,
    onMore: () => setOpen({ kind: "more" }),
  };
  const empty = user.isAdmin ? (
    <EmptyState
      title="まず、部屋を追加しましょう"
      action={
        <Button variant="primary" onClick={() => setOpen({ kind: "add-room" })}>
          <PlusIcon />
          部屋を追加
        </Button>
      }
    >
      リビングやキッチンなど、タブレットを置く部屋の名前を登録します。そのあと、部屋に置くタブレットを登録できます。
    </EmptyState>
  ) : (
    <EmptyState title="まだ部屋がありません">
      管理者が部屋とタブレットを登録すると、ここに出ます。
    </EmptyState>
  );

  return (
    <AppShell
      page={placeKey(place)}
      fit={fit}
      rail={
        <NavRail
          {...nav}
          rooms={rooms}
          devices={devices}
          cameras={cameras}
          noRooms={
            // 広い画面では、部屋の一覧の面が無いので、部屋の並ぶ所で、初めにすることを言う
            // （管理者には、ボタンを重ねず、すぐ下の「管理」へ導く。「部屋を追加」のボタンは「管理」に 1 つだけ）
            roomsQuery.data?.length === 0 && (
              <p className="px-1 py-2 text-xl font-bold leading-snug text-on-rail-soft">
                {user.isAdmin ? "部屋は「管理」で足せます" : "部屋は、まだありません"}
              </p>
            )
          }
        />
      }
      tabs={<NavTabs {...nav} />}
    >
      {place.kind === "home" ? (
        <>
          <h1 className="sr-only">ホーム</h1>
          <HomeBoard
            owner={{ kind: "user", name: user.name }}
            fit={fit}
            calling={calling}
            canManage={user.isAdmin}
          />
        </>
      ) : place.kind === "people" ? (
        <PeopleTab selfUserId={user.userId} calling={calling} />
      ) : place.kind === "manage" ? (
        <Lists>
          {(rooms, devices) => (
            <Manage
              rooms={rooms}
              devices={devices}
              cameras={cameras}
              onAddRoom={() => setOpen({ kind: "add-room" })}
              onAddDevice={() => setOpen({ kind: "add-device" })}
              onEditRoom={(room) => setOpen({ kind: "edit-room", room })}
              onEditDevice={(device) => setOpen({ kind: "edit-device", device })}
              onEditCamera={(camera) => setOpen({ kind: "edit-camera", camera })}
              onEditSounds={() => setOpen({ kind: "sounds" })}
              onEditSoundEffects={() => setOpen({ kind: "sound-effects" })}
              onEditHomeLayout={() => setOpen({ kind: "home-layout" })}
              onEditHomeSettings={() => setOpen({ kind: "home-settings" })}
              onEditQuakeSettings={() => setOpen({ kind: "quake-settings" })}
              onEditHomePhotos={() => setOpen({ kind: "home-photos" })}
            />
          )}
        </Lists>
      ) : (
        <Lists>
          {(rooms, devices) => {
            if (place.kind !== "room") {
              return (
                <RoomIndex
                  rooms={rooms}
                  devices={devices}
                  cameras={cameras}
                  onOpen={(roomId) => setPlace({ kind: "room", roomId })}
                  onBroadcast={broadcast}
                  empty={empty}
                />
              );
            }
            const room = rooms.find((each) => each.id === place.roomId);
            if (room === undefined) return null;
            const roomDevices = devices.filter((each) => each.roomId === room.id);
            const camera = cameras.find((each) => each.id === place.cameraId);
            return camera !== undefined && camera.roomId === room.id ? (
              <CameraScreen
                camera={camera}
                room={room}
                devices={roomDevices}
                calling={calling}
                onClose={() => setPlace({ kind: "room", roomId: room.id })}
                onBroadcast={broadcast}
              />
            ) : (
              <RoomScreen
                room={room}
                devices={roomDevices}
                cameras={cameras.filter((each) => each.roomId === room.id)}
                calling={calling}
                canManage={user.isAdmin}
                onOpenCamera={(cameraId) => setPlace({ kind: "room", roomId: room.id, cameraId })}
                onBack={() => setPlace({ kind: "rooms" })}
                onBroadcast={broadcast}
              />
            );
          }}
        </Lists>
      )}

      <Presence>
        {open?.kind === "add-room" && <RoomDialog key="add-room" deviceCount={0} onClose={close} />}
        {open?.kind === "edit-room" && (
          <RoomDialog
            key="edit-room"
            room={open.room}
            deviceCount={
              devices.filter((d) => d.roomId === open.room.id).length +
              cameras.filter((camera) => camera.roomId === open.room.id).length
            }
            onClose={close}
          />
        )}
        {open?.kind === "add-device" && (
          <AddDeviceDialog key="add-device" rooms={rooms} onClose={close} />
        )}
        {open?.kind === "edit-device" && (
          <DeviceDialog key="edit-device" device={open.device} rooms={rooms} onClose={close} />
        )}
        {open?.kind === "edit-camera" && (
          <CameraDialog key="edit-camera" camera={open.camera} rooms={rooms} onClose={close} />
        )}
        {open?.kind === "sounds" && <SoundsDialog key="sounds" onClose={close} />}
        {open?.kind === "sound-effects" && (
          <SoundEffectsDialog key="sound-effects" onClose={close} />
        )}
        {open?.kind === "home-layout" && home && (
          <HomeLayoutDialog key="home-layout" home={home} onClose={close} />
        )}
        {open?.kind === "home-settings" && home && (
          <HomeSettingsDialog key="home-settings" home={home} onClose={close} />
        )}
        {open?.kind === "quake-settings" && home && (
          <QuakeSettingsDialog key="quake-settings" home={home} onClose={close} />
        )}
        {open?.kind === "home-photos" && home && (
          <HomePhotosDialog key="home-photos" home={home} onClose={close} />
        )}
        {open?.kind === "more" && (
          <MoreDialog key="more" onClose={close}>
            {logout.isError && <Notice tone="danger">{errorMessage(logout.error)}</Notice>}
            <div>
              <Button busy={logout.isPending} onClick={() => logout.mutate()}>
                {!logout.isPending && <LogoutIcon className="size-6 shrink-0" />}
                ログアウト
              </Button>
            </div>
          </MoreDialog>
        )}
        {open?.kind === "start-call" && (
          <StartCallDialog
            key="start-call"
            rooms={rooms}
            devices={devices}
            calling={calling}
            onClose={close}
          />
        )}
      </Presence>
    </AppShell>
  );
}
