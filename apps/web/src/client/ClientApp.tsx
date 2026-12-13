import type { Camera, Device, Room, Switch, UserPrincipal } from "@comu/shared";
import { useState } from "react";
import { useStartCall } from "../calls/CallProvider";
import { StartCallDialog } from "../calls/StartCallDialog";
import { useCameras, useCar, useDevices, useHome, useRooms, useSwitches } from "../queries";
import { ConnectionNotice } from "../realtime/ConnectionNotice";
import { Lists } from "../screens/Lists";
import { PeopleFace } from "../screens/PeopleFace";
import { useOnlinePeopleCount } from "../screens/PeopleList";
import { CameraFace } from "../screens/room/CameraFace";
import { RoomFace } from "../screens/room/RoomFace";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { PlusIcon } from "../ui/icons";
import { Presence } from "../ui/motion";
import { PageBody, WebShell } from "../ui/WebPage";
import { ClientHome } from "./ClientHome";
import { ClientNav } from "./ClientNav";
import { ClientRooms } from "./ClientRooms";
import { Manage } from "./Manage";
import { AddDeviceDialog } from "./manage/AddDeviceDialog";
import { CameraDialog } from "./manage/CameraDialog";
import { CarDialog } from "./manage/CarDialog";
import { DeviceDialog } from "./manage/DeviceDialog";
import { HomeLayoutDialog } from "./manage/HomeLayoutDialog";
import { HomePhotosDialog } from "./manage/HomePhotosDialog";
import { HomeSettingsDialog } from "./manage/HomeSettingsDialog";
import { QuakeSettingsDialog } from "./manage/QuakeSettingsDialog";
import { RoomDialog } from "./manage/RoomDialog";
import { SoundEffectsDialog } from "./manage/SoundEffectsDialog";
import { SoundsDialog } from "./manage/SoundsDialog";
import { SwitchDialog } from "./manage/SwitchDialog";
import { clientPlaceKey, useClientPlace } from "./place";
import { Settings } from "./Settings";

type Open =
  | { kind: "add-room" }
  | { kind: "edit-room"; room: Room }
  | { kind: "add-device" }
  | { kind: "edit-device"; device: Device }
  | { kind: "edit-camera"; camera: Camera }
  | { kind: "edit-switch"; item: Switch }
  | { kind: "sounds" }
  | { kind: "sound-effects" }
  | { kind: "home-layout" }
  | { kind: "home-settings" }
  | { kind: "quake-settings" }
  | { kind: "home-photos" }
  | { kind: "car" }
  | { kind: "start-call" };

/**
 * ログインした人の画面（クライアント。スマホ・パソコン）。行き先の帯（スマホでは下、広い画面では上に浮かぶ）と、ページ。
 * 行き先は 4 つ（どの幅でも同じ）:
 *   ホーム … すぐ呼べる一覧（出られなかった呼び出し・いまの通話・部屋ごとのタブレットとカメラ・つながっている人）
 *   部屋   … 部屋の一覧から、1 部屋ずつ。行の上で、呼ぶ・タブレットで音を鳴らす・映す（カメラの面）・照明を点ける・放送
 *   人     … いま comu を開いている、ほかの人（押して呼び出す）
 *   設定   … この画面の見え方（文字サイズ・画面の色・色合い）・ログアウト。管理者には、部屋と端末・キオスクのホーム・家の音も
 * 壁のタブレットの画面（キオスク）とは、別の組み立て（`kiosk/KioskApp.tsx`）。時計・天気の掲示板は、キオスクだけ。
 */
export function ClientApp({ user }: { user: UserPrincipal }) {
  const calling = useStartCall();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  // ダイアログに渡す一覧（行き先の中身と同じ問い合わせ。まだ取れていない間は、ダイアログも開かない）
  const roomsQuery = useRooms();
  const rooms = roomsQuery.data ?? [];
  const devices = useDevices().data ?? [];
  const cameras = useCameras().data ?? [];
  const switches = useSwitches().data ?? [];
  const home = useHome().data;
  const car = useCar().data;
  const online = useOnlinePeopleCount(user.userId);
  // 消えた部屋は、ホームに戻す（一覧が取れるまでは、そのまま待つ）
  const [place, setPlace] = useClientPlace(
    (p) =>
      p.kind !== "room" ||
      roomsQuery.data === undefined ||
      rooms.some((room) => room.id === p.roomId),
  );
  // 押した時の音は、鳴らさない（キオスクだけの物。利用者が決めた。2026-12-01）
  const broadcast =
    devices.length > 0
      ? () => {
          calling.clearFailure();
          setOpen({ kind: "start-call" });
        }
      : undefined;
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
      タブレットを置く部屋を、先に登録します。
    </EmptyState>
  ) : (
    <EmptyState title="まだ部屋がありません">
      管理者が部屋とタブレットを登録すると、ここに出ます。
    </EmptyState>
  );

  return (
    <WebShell
      page={clientPlaceKey(place)}
      header={<ClientNav place={place} onChoose={setPlace} online={online} />}
      // サーバーとつながっていない間は、どの行き先でも、帯のすぐ下で知らせる
      notice={<ConnectionNotice />}
    >
      {place.kind === "home" ? (
        <ClientHome
          userId={user.userId}
          cameras={cameras}
          calling={calling}
          onOpenCamera={(roomId, cameraId) => setPlace({ kind: "room", roomId, cameraId })}
          onBroadcast={broadcast}
          empty={empty}
        />
      ) : place.kind === "people" ? (
        <PeopleFace userId={user.userId} calling={calling} />
      ) : place.kind === "settings" ? (
        <Settings user={user}>
          {user.isAdmin && (
            <Lists>
              {(rooms, devices) => (
                <Manage
                  rooms={rooms}
                  devices={devices}
                  cameras={cameras}
                  switches={switches}
                  car={car?.enabled ? car : undefined}
                  onAddRoom={() => setOpen({ kind: "add-room" })}
                  onAddDevice={() => setOpen({ kind: "add-device" })}
                  onEditRoom={(room) => setOpen({ kind: "edit-room", room })}
                  onEditDevice={(device) => setOpen({ kind: "edit-device", device })}
                  onEditCamera={(camera) => setOpen({ kind: "edit-camera", camera })}
                  onEditSwitch={(item) => setOpen({ kind: "edit-switch", item })}
                  onEditSounds={() => setOpen({ kind: "sounds" })}
                  onEditSoundEffects={() => setOpen({ kind: "sound-effects" })}
                  onEditHomeLayout={() => setOpen({ kind: "home-layout" })}
                  onEditHomeSettings={() => setOpen({ kind: "home-settings" })}
                  onEditQuakeSettings={() => setOpen({ kind: "quake-settings" })}
                  onEditHomePhotos={() => setOpen({ kind: "home-photos" })}
                  onEditCar={() => setOpen({ kind: "car" })}
                />
              )}
            </Lists>
          )}
        </Settings>
      ) : (
        <Lists wrap={(state) => <PageBody>{state}</PageBody>}>
          {(rooms, devices) => {
            if (place.kind !== "room") {
              return (
                <ClientRooms
                  rooms={rooms}
                  devices={devices}
                  cameras={cameras}
                  switches={switches}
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
              <CameraFace
                camera={camera}
                room={room}
                devices={roomDevices}
                calling={calling}
                onClose={() => setPlace({ kind: "room", roomId: room.id })}
                onBroadcast={broadcast}
              />
            ) : (
              <RoomFace
                room={room}
                devices={roomDevices}
                cameras={cameras.filter((each) => each.roomId === room.id)}
                switches={switches.filter((each) => each.roomId === room.id)}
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
              cameras.filter((camera) => camera.roomId === open.room.id).length +
              switches.filter((item) => item.roomId === open.room.id).length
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
        {open?.kind === "edit-switch" && (
          <SwitchDialog key="edit-switch" item={open.item} rooms={rooms} onClose={close} />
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
        {open?.kind === "car" && (
          <CarDialog key="car" cameras={cameras} rooms={rooms} onClose={close} />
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
    </WebShell>
  );
}
