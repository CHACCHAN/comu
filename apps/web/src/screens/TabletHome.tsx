import { DEFAULT_CALL_VOLUME, type DevicePrincipal } from "@comu/shared";
import { useEffect, useId, useState } from "react";
import { useAlertShowing } from "../alerts/AlertProvider";
import { setCallVolume } from "../call-volume";
import { useCallView, useStartCall } from "../calls/CallProvider";
import { StartCallDialog } from "../calls/StartCallDialog";
import { useDevices, useRooms } from "../queries";
import { useSoundEffectReceiver } from "../sound-panel/use-sound-effect-receiver";
import { AppBuild } from "../ui/AppBuild";
import { cx } from "../ui/cx";
import { HomeIcon, PeopleIcon, RoomsIcon } from "../ui/icons";
import { Presence } from "../ui/motion";
import { Plate } from "../ui/Plate";
import { AppShell } from "../ui/Shell";
import { type TabDef, TabPanels, Tabs } from "../ui/Tabs";
import { TextSizeSwitch } from "../ui/TextSize";
import { useTapSound } from "../ui/use-tap-sound";
import { useRoomy, useWide } from "../ui/use-wide";
import { useReloadOnNewBuild } from "../web-build";
import { DarkScreen } from "./DarkScreen";
import { HomeBoard } from "./home/HomeBoard";
import { NowPanel, NowStrip } from "./NowPanel";
import { PeopleTab, useOnlinePeopleCount } from "./PeopleList";
import { RoomsTab } from "./RoomsTab";
import { useDimWhenIdle } from "./use-dim-when-idle";
import { useRememberedTab } from "./use-tab";

const TAB_IDS = ["home", "rooms", "people"] as const;
type TabId = (typeof TAB_IDS)[number];

/**
 * 登録済みのタブレットの画面。壁に掛けたまま、1 m 離れても読める。
 *   ホーム … 家の入口の画面（時計・天気予報・ニュース・写真・いまの様子）。管理者が決めた配置で、送らずに全部が見える
 *   部屋   … 部屋のタイル（押して開くと、呼び出す・音を鳴らす）と、「放送・まとめて呼ぶ」
 *   人     … いま comu を開いている人（スマホ・パソコン）のタイル（押して開くと、呼び出す）。タブの肩に、人数
 * 上の帯の右に、この端末の部屋（名札）と名前。下の帯に文字サイズ。管理の操作とログアウトは出さない。
 * アプリの中では、しばらく誰も触らないと、ディスプレイが暗くなり、真っ黒な画面に時計だけになる
 * （`useDimWhenIdle`・`DarkScreen`。時間と明るさは、端末ごとの設定）。暗くなったら、ホームに戻しておく。
 * ほかの画面のサウンドパネルから、この部屋に鳴らされた効果音を鳴らす（`useSoundEffectReceiver`）。
 * 通話でつながったら、通話の音量を、端末ごとの設定にそろえる（アプリの中だけ。`setCallVolume`）。
 */
export function TabletHome({ device }: { device: DevicePrincipal }) {
  const calling = useStartCall();
  const wide = useWide();
  const roomy = useRoomy();
  const base = useId();
  const [tab, setTab] = useRememberedTab<TabId>(TAB_IDS, "home");
  const [choosing, setChoosing] = useState(false);
  const rooms = useRooms().data ?? [];
  const devices = useDevices().data ?? [];
  const online = useOnlinePeopleCount();
  const callScreen = useCallView().screen;
  const inCall = callScreen !== "none";
  // この端末の設定（管理者が「端末の変更」で決める）。一覧が変わると、すぐに追いかける
  const self = devices.find((other) => other.id === device.deviceId);
  // 緊急地震速報が出ている間は、暗くしない（暗くしていれば、戻す）
  const dim = useDimWhenIdle(
    self && { afterSeconds: self.dimAfterSeconds, brightness: self.dimBrightness },
    useAlertShowing(),
  );
  // サーバーに新しい画面が出たら、自分で読み込み直す（壁に掛けたままなので、人は読み込み直さない）。通話の間は待つ
  useReloadOnNewBuild(inCall);
  // 押した時の音（端末ごとの設定。通話の間は、マイクが拾うので鳴らさない）
  useTapSound((self?.tapSound ?? true) && !inCall);
  // サウンドパネルから、この部屋に鳴らされた効果音
  useSoundEffectReceiver();
  // 通話でつながったら（マイクが開き、端末が「通話」の状態になってから）、通話の音量をそろえる
  const talking = callScreen === "talking";
  const callVolume = self?.callVolume ?? DEFAULT_CALL_VOLUME;
  useEffect(() => {
    if (talking) setCallVolume(callVolume);
  }, [talking, callVolume]);
  // 次に来た人が、家の入口の画面から始められるように
  useEffect(() => {
    if (dim.dark) setTab("home");
  }, [dim.dark, setTab]);
  // 部屋の名前は、一覧が取れるまで分からない
  const roomName = rooms.find((room) => room.id === device.roomId)?.name ?? "部屋";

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
  ];
  // ホームは、広い画面では、見えている広さにぴったり収める
  const fit = tab === "home" && roomy;

  return (
    <AppShell
      tabs={<Tabs base={base} label="画面" tabs={tabs} value={tab} onChange={setTab} />}
      aside={
        <p className="hidden min-w-0 shrink-0 items-center gap-3 md:flex">
          <Plate>{roomName}</Plate>
          <span className="max-w-[12em] truncate font-display font-extrabold">{device.name}</span>
        </p>
      }
      fit={fit}
      side={tab !== "home" && wide ? <NowPanel calling={calling} /> : undefined}
      bottom={
        <>
          <TextSizeSwitch />
          <AppBuild />
        </>
      }
    >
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
                // 暗くなったら、広げていた面も、元の配置に戻す
                key={dim.dark ? "dark" : "awake"}
                owner={{ kind: "device", roomName, deviceName: device.name }}
                fit={fit}
                calling={calling}
              />
            </>
          ) : (
            <>
              {!wide && <NowStrip calling={calling} />}
              {id === "rooms" ? (
                <RoomsTab
                  selfDeviceId={device.deviceId}
                  calling={calling}
                  onBroadcast={
                    devices.length > 1
                      ? () => {
                          calling.clearFailure();
                          setChoosing(true);
                        }
                      : undefined
                  }
                />
              ) : (
                <PeopleTab calling={calling} />
              )}
            </>
          )
        }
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
