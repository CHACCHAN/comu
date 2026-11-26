import type { Device, Room } from "@comu/shared";
import type { ReactNode } from "react";
import { errorMessage } from "../messages";
import { useDevices, useRooms } from "../queries";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

/**
 * 部屋と端末の一覧を取り、そろったら中身を出す。
 * 待っている間と、取れなかった時の見た目を、利用者の画面とタブレットの画面でそろえる。
 */
export function Lists({ children }: { children: (rooms: Room[], devices: Device[]) => ReactNode }) {
  const rooms = useRooms();
  const devices = useDevices();

  if (rooms.data && devices.data) return children(rooms.data, devices.data);

  const error = rooms.error ?? devices.error;
  if (error) {
    return (
      <div className="flex max-w-xl flex-col items-start gap-4">
        <Notice tone="danger">{errorMessage(error)}</Notice>
        <Button
          onClick={() => {
            rooms.refetch();
            devices.refetch();
          }}
        >
          もう一度試す
        </Button>
      </div>
    );
  }

  return (
    <p className="flex items-center gap-3 text-ink-soft">
      <Spinner />
      読み込んでいます
    </p>
  );
}
