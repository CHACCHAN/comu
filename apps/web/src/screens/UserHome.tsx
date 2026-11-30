import type { Camera, Device, Room, UserPrincipal } from "@comu/shared";
import { useId, useState } from "react";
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
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/EmptyState";
import { GearIcon, HomeIcon, LogoutIcon, PeopleIcon, PlusIcon, RoomsIcon } from "../ui/icons";
import { Presence } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { AppShell } from "../ui/Shell";
import { type TabDef, TabPanels, Tabs } from "../ui/Tabs";
import { TextSizeSwitch } from "../ui/TextSize";
import { useTapSound } from "../ui/use-tap-sound";
import { useRoomy, useWide } from "../ui/use-wide";
import { HomeBoard } from "./home/HomeBoard";
import { Lists } from "./Lists";
import { Manage } from "./Manage";
import { NowPanel, NowStrip } from "./NowPanel";
import { PeopleTab, useOnlinePeopleCount } from "./PeopleList";
import { RoomsTab } from "./RoomsTab";
import { useRememberedTab } from "./use-tab";

const TAB_IDS = ["home", "rooms", "people", "manage"] as const;
type TabId = (typeof TAB_IDS)[number];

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
  | { kind: "start-call" };

/**
 * ログインした利用者の画面。
 *   ホーム … 家の入口の画面（時計・天気予報・ニュース・写真・いまの様子）。広い画面では、送らずに全部が見える
 *   部屋   … 部屋のタイル（押して開くと、呼び出す・タブレットで音を鳴らす）と、「放送・まとめて呼ぶ」
 *   人     … いま comu を開いている、ほかの人のタイル（押して開くと、呼び出す）。タブの肩に、人数
 *   管理   … 部屋と端末（タブレット・カメラ）・ホームの画面・家の音・効果音を、変える（管理者だけ）
 * ホームのほかでは、右（狭い画面では上）に「いまの様子」。下の帯に文字サイズとログアウト。
 */
export function UserHome({ user }: { user: UserPrincipal }) {
  const logout = useLogout();
  const calling = useStartCall();
  const wide = useWide();
  const roomy = useRoomy();
  const base = useId();
  // 管理のタブは、管理者にだけある
  const [tab, setTab] = useRememberedTab<TabId>(
    user.isAdmin ? TAB_IDS : TAB_IDS.filter((id) => id !== "manage"),
    "home",
  );
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  // ダイアログに渡す一覧（タブの中身と同じ問い合わせ。まだ取れていない間は、ダイアログも開かない）
  const rooms = useRooms().data ?? [];
  const devices = useDevices().data ?? [];
  const cameras = useCameras().data ?? [];
  const home = useHome().data;
  const online = useOnlinePeopleCount(user.userId);
  // 押した時の音（通話の間は、マイクが拾うので鳴らさない）
  useTapSound(useCallView().screen === "none");

  const tabs: Array<TabDef<TabId>> = [
    { id: "home", label: "ホーム", icon: <HomeIcon /> },
    { id: "rooms", label: "部屋", icon: <RoomsIcon /> },
    {
      id: "people",
      label: "人",
      icon: <PeopleIcon />,
      badge: online,
      badgeLabel: `いま ${online} 人`,
    },
    ...(user.isAdmin ? [{ id: "manage" as const, label: "管理", icon: <GearIcon /> }] : []),
  ];
  // ホームは、広い画面では、見えている広さにぴったり収める
  const fit = tab === "home" && roomy;

  return (
    <AppShell
      tabs={<Tabs base={base} label="画面" tabs={tabs} value={tab} onChange={setTab} />}
      fit={fit}
      side={tab !== "home" && wide ? <NowPanel calling={calling} /> : undefined}
      bottom={
        <>
          <TextSizeSwitch />
          <Button className="px-4 sm:px-5" busy={logout.isPending} onClick={() => logout.mutate()}>
            {!logout.isPending && <LogoutIcon className="size-6 shrink-0 max-sm:hidden" />}
            ログアウト
          </Button>
        </>
      }
    >
      {logout.isError && (
        <div className="pb-4">
          <Notice tone="danger">{errorMessage(logout.error)}</Notice>
        </div>
      )}

      <TabPanels
        base={base}
        tabs={tabs}
        value={tab}
        className={cx("flex flex-col gap-4 sm:gap-5", fit && "min-h-0 flex-1")}
      >
        {(id) =>
          id === "home" ? (
            <>
              <h1 className="sr-only">ホーム</h1>
              {!fit && <NowStrip calling={calling} />}
              <HomeBoard
                owner={{ kind: "user", name: user.name }}
                fit={fit}
                calling={calling}
                canManage={user.isAdmin}
              />
            </>
          ) : (
            <>
              {!wide && <NowStrip calling={calling} />}
              {id === "rooms" && (
                <RoomsTab
                  calling={calling}
                  canManage={user.isAdmin}
                  onBroadcast={
                    devices.length > 0
                      ? () => {
                          calling.clearFailure();
                          setOpen({ kind: "start-call" });
                        }
                      : undefined
                  }
                  empty={
                    user.isAdmin ? (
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
                    )
                  }
                />
              )}
              {id === "people" && <PeopleTab selfUserId={user.userId} calling={calling} />}
              {id === "manage" && (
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
              )}
            </>
          )
        }
      </TabPanels>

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
