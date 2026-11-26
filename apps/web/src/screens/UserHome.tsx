import type { Device, Room, UserPrincipal } from "@comu/shared";
import { useId, useState } from "react";
import { useStartCall } from "../calls/CallProvider";
import { StartCallDialog } from "../calls/StartCallDialog";
import { AddDeviceDialog } from "../manage/AddDeviceDialog";
import { DeviceDialog } from "../manage/DeviceDialog";
import { RoomDialog } from "../manage/RoomDialog";
import { SoundsDialog } from "../manage/SoundsDialog";
import { errorMessage } from "../messages";
import { useDevices, useLogout, useRooms } from "../queries";
import { useConnectionLost } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Clock, greetingAt, Hero } from "../ui/Hero";
import { GearIcon, HomeIcon, LogoutIcon, MegaphoneIcon, PlusIcon } from "../ui/icons";
import { Presence } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { AppShell } from "../ui/Shell";
import { type TabDef, TabPanels, Tabs } from "../ui/Tabs";
import { TextSizeSwitch } from "../ui/TextSize";
import { useWide } from "../ui/use-wide";
import { Lists } from "./Lists";
import { Manage } from "./Manage";
import { NowPanel, NowStrip } from "./NowPanel";
import { RoomList } from "./RoomList";

type TabId = "home" | "manage";

const HOME: TabDef<TabId> = { id: "home", label: "ホーム", icon: <HomeIcon /> };
const MANAGE: TabDef<TabId> = { id: "manage", label: "管理", icon: <GearIcon /> };

type Open =
  | { kind: "add-room" }
  | { kind: "edit-room"; room: Room }
  | { kind: "add-device" }
  | { kind: "edit-device"; device: Device }
  | { kind: "sounds" }
  | { kind: "start-call" };

/**
 * ログインした利用者のホーム。
 *   ホーム … あいさつと「放送・まとめて呼ぶ」、部屋のカード（呼び出す）
 *   管理   … 部屋と端末を、追加する・変える・削除する（管理者だけ）
 * 右（狭い画面では上）に「いまの様子」、下の帯に文字サイズとログアウト。
 */
export function UserHome({ user }: { user: UserPrincipal }) {
  const logout = useLogout();
  const calling = useStartCall();
  const wide = useWide();
  const lost = useConnectionLost();
  const base = useId();
  const [tab, setTab] = useState<TabId>("home");
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  // ダイアログに渡す一覧（タブの中身と同じ問い合わせ。まだ取れていない間は、ダイアログも開かない）
  const rooms = useRooms().data ?? [];
  const devices = useDevices().data ?? [];

  const tabs = user.isAdmin ? [HOME, MANAGE] : [HOME];
  const startCall = () => {
    calling.clearFailure();
    setOpen({ kind: "start-call" });
  };

  return (
    <AppShell
      tabs={<Tabs base={base} label="画面" tabs={tabs} value={tab} onChange={setTab} />}
      side={wide ? <NowPanel /> : undefined}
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

      <TabPanels base={base} tabs={tabs} value={tab} className="flex flex-col gap-4 sm:gap-5">
        {(id) =>
          id === "manage" ? (
            <>
              {!wide && <NowStrip />}
              <Lists>
                {(rooms, devices) => (
                  <Manage
                    rooms={rooms}
                    devices={devices}
                    onAddRoom={() => setOpen({ kind: "add-room" })}
                    onAddDevice={() => setOpen({ kind: "add-device" })}
                    onEditRoom={(room) => setOpen({ kind: "edit-room", room })}
                    onEditDevice={(device) => setOpen({ kind: "edit-device", device })}
                    onEditSounds={() => setOpen({ kind: "sounds" })}
                  />
                )}
              </Lists>
            </>
          ) : (
            <>
              <Hero className="grid items-center gap-x-8 gap-y-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <h1 className="font-display text-2xl font-extrabold lg:text-3xl">
                    <span className="inline-block">{greetingAt(new Date().getHours())}、</span>
                    <span className="inline-block">{user.name} さん</span>
                  </h1>
                  <p className="max-w-[26em] text-ink-soft">
                    呼びたい部屋の「呼び出す」を押してください。家じゅうへの放送もできます。
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:items-end">
                  <Clock className="hidden items-end sm:flex" />
                  {devices.length > 0 && (
                    <Button
                      variant="primary"
                      size="lg"
                      // くり返す動きは 3 つまで。つなぎ直している印が回っている間は、つやを休ませる
                      shine={!lost}
                      // 狭い画面で文字サイズ「大」にしても、1 行に収める
                      className="w-full whitespace-nowrap sm:w-auto large-text:max-sm:px-4! large-text:max-sm:text-base!"
                      onClick={startCall}
                    >
                      <MegaphoneIcon className="size-7 shrink-0" />
                      放送・まとめて呼ぶ
                    </Button>
                  )}
                </div>
              </Hero>

              {!wide && <NowStrip />}

              <section className="flex flex-col gap-3">
                <h2 className="font-display text-xl font-extrabold">部屋と端末</h2>
                <Lists>
                  {(rooms, devices) =>
                    rooms.length === 0 ? (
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
                    ) : (
                      <RoomList
                        rooms={rooms}
                        devices={devices}
                        calling={calling}
                        canManage={user.isAdmin}
                      />
                    )
                  }
                </Lists>
              </section>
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
            deviceCount={devices.filter((d) => d.roomId === open.room.id).length}
            onClose={close}
          />
        )}
        {open?.kind === "add-device" && (
          <AddDeviceDialog key="add-device" rooms={rooms} onClose={close} />
        )}
        {open?.kind === "edit-device" && (
          <DeviceDialog key="edit-device" device={open.device} rooms={rooms} onClose={close} />
        )}
        {open?.kind === "sounds" && <SoundsDialog key="sounds" onClose={close} />}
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
