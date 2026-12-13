import type { Device, Room } from "@comu/shared";
import type { ReactNode } from "react";
import { errorMessage } from "../messages";
import { useDevices, useRooms } from "../queries";
import { Button } from "../ui/Button";
import { PANEL } from "../ui/Card";
import { cx } from "../ui/cx";
import { Notice } from "../ui/Notice";

/**
 * 部屋と端末の一覧を取り、そろったら中身を出す。
 * 待っている間と、取れなかった時の見た目を、利用者の画面とタブレットの画面でそろえる。
 */
export function Lists({
  children,
  wrap = (state) => state,
}: {
  children: (rooms: Room[], devices: Device[]) => ReactNode;
  /** 待っている間・取れなかった時の物を、包む（置く側の余白に合わせる時）。中身（`children`）は、包まない。 */
  wrap?: (state: ReactNode) => ReactNode;
}) {
  const rooms = useRooms();
  const devices = useDevices();

  if (rooms.data && devices.data) return children(rooms.data, devices.data);

  const error = rooms.error ?? devices.error;
  if (error) {
    return wrap(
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
      </div>,
    );
  }

  return wrap(
    <div className="flex flex-col gap-3">
      <p className="font-display font-extrabold text-ink-soft">読み込んでいます</p>
      {/* これから並ぶカードの場所を、うすく見せておく（取れた時に、画面が大きく動かないように） */}
      <div
        aria-hidden="true"
        className="grid animate-voice gap-4 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            // スマホでは、1 枚だけ
            className={cx(PANEL, "flex-col gap-3 p-3.5 sm:p-4", i > 0 ? "hidden sm:flex" : "flex")}
          >
            <div className="h-20 rounded-inset bg-well" />
            <div className="h-8 w-28 rounded-full bg-well" />
            <div className="h-14 rounded-inset bg-well" />
          </div>
        ))}
      </div>
    </div>,
  );
}
