import type { Camera, Device, Room } from "@comu/shared";
import { type MouseEvent, useState } from "react";
import type { useStartCall } from "../../calls/CallProvider";
import { CameraStage } from "../../cameras/CameraStage";
import { errorMessage } from "../../messages";
import { Button } from "../../ui/Button";
import {
  ExpandIcon,
  MegaphoneIcon,
  PhoneIcon,
  RecenterIcon,
  ShrinkIcon,
  SpeakerIcon,
  SpeakerOffIcon,
} from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { PageHead, PageStage, PageStageSection } from "../../ui/WebPage";
import { useCameraFace } from "./use-camera-face";

/**
 * カメラの映像の面（キオスクも、クライアントも、この形。部屋の面と入れ替わる。行き先は、その部屋が選ばれたまま）。
 *   見出し … カメラの名前。上に、部屋の面へ戻る「〈部屋〉」。右に、いちばんしてほしい事（主役）を 1 つ:
 *            その部屋に呼べるタブレットがあれば「〈部屋〉 を呼ぶ」、無ければ「ほかの部屋に知らせる」（放送を開く）
 *   映像   … 見えている高さに入る大きさ（16:9）。細い線の枠に、ぴったり入れる。首振りできるカメラは、
 *            映像の 4 つの辺のまん中に、小さな矢印（台は置かない）
 *   帯     … 映像のすぐ下の、同じ枠の中。左に「元の向き」（戻せるカメラだけ）・「音を出す／音を消す」（音の届いた
 *            カメラだけ。届かなければ、右に「音は聞こえません」）・「大きく映す」（広い画面だけ。狭い画面では、
 *            広げても映像が大きくならない）。うまくいかなかった時は、枠の下に、その訳
 *   広げた時 … 見出しを外し、映像を、見えている広さいっぱいにする（ホームの広げた升と同じ）。上に「元の大きさに戻す」。Esc でも戻る
 * 働き（首振り・呼べるか・呼ぶ・広げる・音）は `useCameraFace`、映像の窓と矢印は `CameraStage`。
 */
export function CameraFace({
  camera,
  room,
  devices,
  selfDeviceId,
  calling,
  onClose,
  onBroadcast,
}: {
  camera: Camera;
  room: Room;
  /** その部屋のタブレット（カメラの面から、その部屋を呼べる）。 */
  devices: Device[];
  /** この画面を出しているタブレット（キオスク。自分は呼べないので、呼べるかに数えない）。 */
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  /** 部屋の面へ戻る。 */
  onClose: () => void;
  /** 「ほかの部屋に知らせる」（呼べるタブレットの無い部屋のカメラ）。 */
  onBroadcast?: () => void;
}) {
  const {
    moving,
    homing,
    goHome,
    callable,
    callPending,
    callRoom,
    problem,
    wide,
    setWide,
    audio,
    setAudio,
    sound,
    setSound,
  } = useCameraFace({
    camera,
    room,
    devices,
    selfDeviceId,
    calling,
    onClose,
  });
  // キーボードで広げた・戻した時は、押した先のボタンへ、選ぶ所を移す（指で押した時は、枠を出さない）
  const [keyboard, setKeyboard] = useState(false);
  const toggleWide = (next: boolean) => (event: MouseEvent) => {
    setKeyboard(event.detail === 0);
    setWide(next);
  };
  return (
    <>
      {!wide && (
        <PageHead
          title={camera.name}
          back={{ label: room.name, "aria-label": `${room.name}に戻る`, onClick: onClose }}
          action={
            callable ? (
              <Button
                variant="primary"
                aria-label={`「${room.name}」を呼び出す`}
                busy={callPending}
                disabled={calling.busy}
                onClick={callRoom}
              >
                {!callPending && <PhoneIcon className="size-6 shrink-0" />}
                {room.name} を呼ぶ
              </Button>
            ) : (
              onBroadcast && (
                <Button variant="primary" disabled={calling.busy} onClick={onBroadcast}>
                  <MegaphoneIcon className="size-6 shrink-0" />
                  ほかの部屋に知らせる
                </Button>
              )
            )
          }
        />
      )}
      <PageStageSection
        wide={wide}
        label={`カメラ「${camera.name}」（大きく映しています）`}
        back={
          <Button autoFocus={keyboard} onClick={toggleWide(false)}>
            <ShrinkIcon className="size-6 shrink-0" />
            元の大きさに戻す
          </Button>
        }
      >
        <PageStage
          wide={wide}
          tools={
            <>
              {/* 元の向き（真ん中）へ戻す。戻せるカメラ（HA が、向きを数で決めて動かせると言っている）だけ */}
              {camera.panTilt && camera.panTiltHome && (
                <Button
                  variant="quiet"
                  aria-label="元の向きに戻す"
                  busy={homing}
                  disabled={!camera.available || moving.isPending}
                  onClick={goHome}
                >
                  {!homing && <RecenterIcon className="size-6 shrink-0" />}
                  元の向き
                </Button>
              )}
              {audio && (
                <Button variant="quiet" onClick={() => setSound(!sound)}>
                  {sound ? (
                    <SpeakerOffIcon className="size-6 shrink-0" />
                  ) : (
                    <SpeakerIcon className="size-6 shrink-0" />
                  )}
                  {sound ? "音を消す" : "音を出す"}
                </Button>
              )}
              {!wide && (
                <Button
                  variant="quiet"
                  // 狭い画面（スマホ・縦に置いたタブレット）では、広げても、映像は幅で決まって大きくならない
                  className="max-lg:hidden"
                  disabled={!camera.available}
                  autoFocus={keyboard}
                  onClick={toggleWide(true)}
                >
                  <ExpandIcon className="size-6 shrink-0" />
                  大きく映す
                </Button>
              )}
            </>
          }
          note={!audio && "音は聞こえません"}
          notice={problem !== null && <Notice tone="danger">{errorMessage(problem)}</Notice>}
        >
          <CameraStage camera={camera} moving={moving} sound={sound} onAudio={setAudio} />
        </PageStage>
      </PageStageSection>
    </>
  );
}
