import type { Device, Room, UserPrincipal } from "@comu/shared";
import { useState } from "react";
import { AddDeviceDialog } from "../manage/AddDeviceDialog";
import { DeviceDialog } from "../manage/DeviceDialog";
import { RoomDialog } from "../manage/RoomDialog";
import { errorMessage } from "../messages";
import { useLogout } from "../queries";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { PlusIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Shell } from "../ui/Shell";
import { Lists } from "./Lists";
import { RoomList } from "./RoomList";

type Open =
  | { kind: "add-room" }
  | { kind: "edit-room"; room: Room }
  | { kind: "add-device" }
  | { kind: "edit-device"; device: Device };

/** ログインした利用者のホーム。部屋と端末の一覧。管理者には、変えるための操作も出す。 */
export function UserHome({ user }: { user: UserPrincipal }) {
  const logout = useLogout();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  return (
    <Shell
      aside={
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span className="line-clamp-2 text-right text-sm leading-snug text-ink-soft sm:text-base">
            {user.name} さん
          </span>
          <Button className="px-4" busy={logout.isPending} onClick={() => logout.mutate()}>
            ログアウト
          </Button>
        </div>
      }
    >
      {logout.isError && (
        <div className="pb-6">
          <Notice tone="danger">{errorMessage(logout.error)}</Notice>
        </div>
      )}

      <Lists>
        {(rooms, devices) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 pt-4 pb-8 sm:pt-8">
              <h1 className="text-2xl font-bold sm:text-3xl">部屋と端末</h1>
              {user.isAdmin && rooms.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => setOpen({ kind: "add-room" })}>
                    <PlusIcon />
                    部屋を追加
                  </Button>
                  <Button variant="primary" onClick={() => setOpen({ kind: "add-device" })}>
                    <PlusIcon />
                    端末を追加
                  </Button>
                </div>
              )}
            </div>

            {rooms.length === 0 ? (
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
                onEditRoom={
                  user.isAdmin ? (room) => setOpen({ kind: "edit-room", room }) : undefined
                }
                onEditDevice={
                  user.isAdmin ? (device) => setOpen({ kind: "edit-device", device }) : undefined
                }
              />
            )}

            {open?.kind === "add-room" && <RoomDialog deviceCount={0} onClose={close} />}
            {open?.kind === "edit-room" && (
              <RoomDialog
                room={open.room}
                deviceCount={devices.filter((d) => d.roomId === open.room.id).length}
                onClose={close}
              />
            )}
            {open?.kind === "add-device" && <AddDeviceDialog rooms={rooms} onClose={close} />}
            {open?.kind === "edit-device" && (
              <DeviceDialog device={open.device} rooms={rooms} onClose={close} />
            )}
          </>
        )}
      </Lists>
    </Shell>
  );
}
