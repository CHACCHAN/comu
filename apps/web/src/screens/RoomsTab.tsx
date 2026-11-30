import type { ReactNode } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { useConnectionLost } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { MegaphoneIcon } from "../ui/icons";
import { Lists } from "./Lists";
import { RoomList } from "./RoomList";

/**
 * 「部屋」のタブ。部屋ごとの段に、その部屋の端末（タブレット・カメラ）のタイルを並べる（押すと開く）。
 * 見出しの右に、家じゅうへの「放送・まとめて呼ぶ」（部屋をまとめて呼ぶのは、ここから）。
 */
export function RoomsTab({
  selfDeviceId,
  calling,
  canManage = false,
  onBroadcast,
  empty,
}: {
  /** この画面を出しているタブレット自身。 */
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  canManage?: boolean;
  /** 「放送・まとめて呼ぶ」を押した時。呼べる端末が無い時は、渡さない（ボタンを出さない）。 */
  onBroadcast?: () => void;
  /** 部屋が 1 つも無い時に出す案内。 */
  empty?: ReactNode;
}) {
  const lost = useConnectionLost();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="font-display text-2xl font-extrabold">部屋と端末</h1>
          <p className="text-sm text-ink-soft">
            タブレットを押すと、呼び出したり、音を鳴らしたりできます。カメラを押すと、映像が見られます。
          </p>
        </div>
        {onBroadcast && (
          <Button
            variant="primary"
            size="lg"
            // くり返す動きは 3 つまで。つなぎ直している印が回っている間は、つやを休ませる
            shine={!lost}
            // 狭い画面で文字サイズ「大」にしても、1 行に収める
            className="w-full whitespace-nowrap sm:w-auto large-text:max-sm:px-4! large-text:max-sm:text-base!"
            onClick={onBroadcast}
          >
            <MegaphoneIcon className="size-7 shrink-0" />
            放送・まとめて呼ぶ
          </Button>
        )}
      </div>
      <Lists>
        {(rooms, devices) =>
          rooms.length === 0 && empty !== undefined ? (
            empty
          ) : (
            <RoomList
              rooms={rooms}
              devices={devices}
              selfDeviceId={selfDeviceId}
              calling={calling}
              canManage={canManage}
            />
          )
        }
      </Lists>
    </section>
  );
}
