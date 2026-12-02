import { DEFAULT_CALL_VOLUME, type DevicePrincipal } from "@comu/shared";
import { useEffect, useState } from "react";
import { useAlertShowing } from "../alerts/AlertProvider";
import { useCallView, useStartCall } from "../calls/CallProvider";
import { StartCallDialog } from "../calls/StartCallDialog";
import { useCameras, useDevices, useRooms, useSwitches } from "../queries";
import { Lists } from "../screens/Lists";
import { PeopleFace } from "../screens/PeopleFace";
import { useOnlinePeopleCount } from "../screens/PeopleList";
import { CameraFace } from "../screens/room/CameraFace";
import { RoomFace } from "../screens/room/RoomFace";
import { Presence } from "../ui/motion";
import { AppShell } from "../ui/Shell";
import { useTapSound } from "../ui/use-tap-sound";
import { useRoomy } from "../ui/use-wide";
import { useReloadOnNewBuild } from "../web-build";
import { setCallVolume } from "./call-volume";
import { DarkScreen } from "./DarkScreen";
import { HomeBoard } from "./home/HomeBoard";
import { KioskRail } from "./KioskNav";
import { MoreDialog } from "./MoreDialog";
import { NowPill } from "./NowPanel";
import { HOME, placeKey, useRememberedPlace } from "./place";
import { useDimWhenIdle } from "./use-dim-when-idle";
import { useSoundEffectReceiver } from "./use-sound-effect-receiver";

/**
 * 登録済みのタブレットの画面（のれん＋まど）。壁に掛けたまま、2 m 離れても読める。
 * 壁のタブレットの大きさだけに合わせる（縦に置いても、横に置いても、左のレール。下のタブは持たない）。
 * 左のレールで行き先を選ぶ:
 *   ホーム … 家の入口の画面（時計・天気予報・ニュース・写真・いまの様子）。管理者が決めた配置で、送らずに全部が見える
 *   部屋   … 1 部屋ずつ。細い線の行の上で、そのまま呼ぶ・音を鳴らす・映す（カメラの面）・照明を点ける。
 *            下の帯に「放送・まとめて呼ぶ」と、いまの様子の札
 *   人     … いま comu を開いている人（スマホ・パソコン）。押して呼び出す
 * 部屋の面・カメラの面・人の面は、クライアントと同じ物（`screens/room/RoomFace.tsx`・`CameraFace.tsx`・`screens/PeopleFace.tsx`）。
 *   その他 … 文字サイズと画面の色（自動・明・暗）。この端末の部屋と名前
 * アプリの中では、しばらく誰も触らないと、ディスプレイが暗くなり、真っ黒な画面に時計だけになる
 * （`useDimWhenIdle`・`DarkScreen`。時間と明るさは、端末ごとの設定）。暗くなったら、ホームに戻しておく。
 * ほかの画面のサウンドパネルから、この部屋に鳴らされた効果音を鳴らす（`useSoundEffectReceiver`）。
 * 通話でつながったら、通話の音量を、端末ごとの設定にそろえる（アプリの中だけ。`setCallVolume`）。
 */
export function KioskApp({ device }: { device: DevicePrincipal }) {
  const calling = useStartCall();
  const roomy = useRoomy();
  const [choosing, setChoosing] = useState(false);
  const [more, setMore] = useState(false);
  const roomsQuery = useRooms();
  const rooms = roomsQuery.data ?? [];
  const devices = useDevices().data ?? [];
  const cameras = useCameras().data ?? [];
  const switches = useSwitches().data ?? [];
  const online = useOnlinePeopleCount();
  const [place, setPlace] = useRememberedPlace(
    // 消えた部屋は、ホームに戻す（一覧が取れるまでは、そのまま待つ）
    (p) =>
      p.kind !== "room" ||
      roomsQuery.data === undefined ||
      rooms.some((room) => room.id === p.roomId),
  );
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
    if (dim.dark) setPlace(HOME);
  }, [dim.dark, setPlace]);
  // 部屋の名前は、一覧が取れるまで分からない
  const roomName = rooms.find((room) => room.id === device.roomId)?.name ?? "部屋";
  const broadcast =
    devices.length > 1
      ? () => {
          calling.clearFailure();
          setChoosing(true);
        }
      : undefined;
  // ホームは、広い画面では、見えている広さにぴったり収める
  const fit = place.kind === "home" && roomy;
  return (
    <AppShell
      page={placeKey(place)}
      fit={fit}
      rail={
        <KioskRail
          place={place}
          onChoose={setPlace}
          online={online}
          onMore={() => setMore(true)}
          rooms={rooms}
          devices={devices}
          cameras={cameras}
          switches={switches}
          selfDeviceId={device.deviceId}
        />
      }
    >
      {place.kind === "home" ? (
        <>
          <h1 className="sr-only">ホーム</h1>
          <HomeBoard
            // 暗くなったら、広げていた面も、元の配置に戻す
            key={dim.dark ? "dark" : "awake"}
            owner={{ roomName, deviceName: device.name }}
            fit={fit}
            calling={calling}
          />
        </>
      ) : (
        // 面の段を、すき間なく縦に並べる（段どうしは、細い線で区切る。画面の枠の、物どうしの間は空けない）
        <div className="flex flex-col">
          {place.kind === "people" ? (
            <PeopleFace calling={calling} />
          ) : (
            <Lists>
              {(rooms, devices) => {
                const room = rooms.find((each) => each.id === place.roomId);
                if (room === undefined) return null;
                const roomDevices = devices.filter((each) => each.roomId === room.id);
                const camera = cameras.find((each) => each.id === place.cameraId);
                return camera !== undefined && camera.roomId === room.id ? (
                  <CameraFace
                    camera={camera}
                    room={room}
                    devices={roomDevices}
                    selfDeviceId={device.deviceId}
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
                    selfDeviceId={device.deviceId}
                    calling={calling}
                    onOpenCamera={(cameraId) =>
                      setPlace({ kind: "room", roomId: room.id, cameraId })
                    }
                    onBroadcast={broadcast}
                    now={<NowPill calling={calling} />}
                  />
                );
              }}
            </Lists>
          )}
        </div>
      )}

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
        {more && (
          <MoreDialog
            key="more"
            here={{ roomName, deviceName: device.name }}
            onClose={() => setMore(false)}
          />
        )}
      </Presence>

      {dim.dark && <DarkScreen onWake={dim.wake} />}
    </AppShell>
  );
}
