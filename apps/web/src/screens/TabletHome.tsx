import type { DevicePrincipal } from "@comu/shared";
import { useId, useState } from "react";
import { useCallView, useStartCall } from "../calls/CallProvider";
import { StartCallDialog } from "../calls/StartCallDialog";
import { useDevices, useRooms } from "../queries";
import { useConnectionLost } from "../realtime/RealtimeProvider";
import { AppBuild } from "../ui/AppBuild";
import { Button } from "../ui/Button";
import { Clock, Hero } from "../ui/Hero";
import { HomeIcon, MegaphoneIcon } from "../ui/icons";
import { Presence } from "../ui/motion";
import { Plate } from "../ui/Plate";
import { AppShell } from "../ui/Shell";
import { type TabDef, TabPanels, Tabs } from "../ui/Tabs";
import { TextSizeSwitch } from "../ui/TextSize";
import { useWide } from "../ui/use-wide";
import { useReloadOnNewBuild } from "../web-build";
import { DarkScreen } from "./DarkScreen";
import { Lists } from "./Lists";
import { NowPanel, NowStrip } from "./NowPanel";
import { RoomList } from "./RoomList";
import { useDimWhenIdle } from "./use-dim-when-idle";

/** いまあるのは、ホームだけ。自宅内サービス（フェーズ 5）などは、ここにタブを足す。 */
const TABS: Array<TabDef<"home">> = [{ id: "home", label: "ホーム", icon: <HomeIcon /> }];

/**
 * 登録済みのタブレットのホーム。壁に掛けたまま、1 m 離れても読める。
 * 上の面に、この端末の部屋（名札）と名前・時計・「放送・まとめて呼ぶ」。下に、部屋のカード（呼び出す）。
 * 右に「いまの様子」、下の帯に文字サイズ。管理の操作とログアウトは出さない。
 * アプリの中では、しばらく誰も触らないと、ディスプレイが暗くなり、真っ黒な画面に時計だけになる
 * （`useDimWhenIdle`・`DarkScreen`。時間と明るさは、端末ごとの設定）。
 */
export function TabletHome({ device }: { device: DevicePrincipal }) {
  const calling = useStartCall();
  const wide = useWide();
  const lost = useConnectionLost();
  const base = useId();
  const [choosing, setChoosing] = useState(false);
  const rooms = useRooms().data ?? [];
  const devices = useDevices().data ?? [];
  // この端末の設定（管理者が「端末の変更」で決める）。一覧が変わると、すぐに追いかける
  const self = devices.find((other) => other.id === device.deviceId);
  const dim = useDimWhenIdle(
    self && { afterSeconds: self.dimAfterSeconds, brightness: self.dimBrightness },
  );
  // サーバーに新しい画面が出たら、自分で読み込み直す（壁に掛けたままなので、人は読み込み直さない）。通話の間は待つ
  useReloadOnNewBuild(useCallView().screen !== "none");
  // 部屋の名前は、一覧が取れるまで分からない
  const roomName = rooms.find((room) => room.id === device.roomId)?.name ?? "部屋";

  return (
    <AppShell
      tabs={<Tabs base={base} label="画面" tabs={TABS} value="home" onChange={() => {}} />}
      side={wide ? <NowPanel /> : undefined}
      bottom={
        <>
          <TextSizeSwitch />
          <AppBuild />
        </>
      }
    >
      <TabPanels base={base} tabs={TABS} value="home" className="flex flex-col gap-4 sm:gap-5">
        {() => (
          <>
            <Hero className="grid items-center gap-x-8 gap-y-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <h1 className="flex min-w-0 flex-col items-start gap-2.5">
                <span className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-display text-xl font-extrabold text-ink-soft lg:text-2xl">
                    ここは
                  </span>
                  <Plate size="hero">{roomName}</Plate>
                </span>
                <span className="font-display text-xl font-extrabold lg:text-2xl">
                  {device.name}
                </span>
              </h1>
              <div className="flex flex-col gap-3 sm:items-end">
                <Clock className="sm:items-end" />
                {devices.length > 1 && (
                  <Button
                    variant="primary"
                    size="lg"
                    // くり返す動きは 3 つまで。つなぎ直している印が回っている間は、つやを休ませる
                    shine={!lost}
                    // 狭い画面で文字サイズ「大」にしても、1 行に収める
                    className="w-full whitespace-nowrap sm:w-auto large-text:max-sm:px-4! large-text:max-sm:text-base!"
                    onClick={() => {
                      calling.clearFailure();
                      setChoosing(true);
                    }}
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
                {(rooms, devices) => (
                  <RoomList
                    rooms={rooms}
                    devices={devices}
                    selfDeviceId={device.deviceId}
                    calling={calling}
                  />
                )}
              </Lists>
            </section>
          </>
        )}
      </TabPanels>

      <Presence>
        {choosing && (
          <StartCallDialog
            key="start-call"
            rooms={rooms}
            devices={devices}
            selfDeviceId={device.deviceId}
            calling={calling}
            onClose={() => setChoosing(false)}
          />
        )}
      </Presence>

      {dim.dark && <DarkScreen onWake={dim.wake} />}
    </AppShell>
  );
}
