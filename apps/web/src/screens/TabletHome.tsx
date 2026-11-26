import type { DevicePrincipal } from "@comu/shared";
import { Plate } from "../ui/Plate";
import { Shell } from "../ui/Shell";
import { Lists } from "./Lists";
import { RoomList } from "./RoomList";

/**
 * 登録済みのタブレットのホーム（仮）。この端末の部屋と名前を、離れても読める大きさで出す。
 * 通話などを載せた本物のホームは、フェーズ 4 で作る。
 */
export function TabletHome({ device }: { device: DevicePrincipal }) {
  return (
    <Shell>
      <Lists>
        {(rooms, devices) => (
          <div className="grid gap-x-12 gap-y-12 pt-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-6">
            <h1 className="flex flex-col items-start gap-4 lg:sticky lg:top-8 lg:gap-6 lg:self-start">
              <Plate size="xl">
                {rooms.find((room) => room.id === device.roomId)?.name ?? "部屋"}
              </Plate>
              <span className="text-2xl font-bold lg:text-3xl">{device.name}</span>
            </h1>

            <section className="flex flex-col gap-6">
              <h2 className="text-xl font-bold text-ink-soft">家の中の端末</h2>
              <RoomList rooms={rooms} devices={devices} selfDeviceId={device.deviceId} narrow />
            </section>
          </div>
        )}
      </Lists>
    </Shell>
  );
}
