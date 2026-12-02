import type { Camera, Device, Room } from "@comu/shared";
import type { useStartCall } from "../../calls/CallProvider";
import { CameraStage } from "../../cameras/CameraStage";
import { errorMessage } from "../../messages";
import { Button } from "../../ui/Button";
import { MegaphoneIcon, PhoneIcon, RecenterIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { PageHead, PageSection, PageStage } from "../../ui/WebPage";
import { useCameraFace } from "./use-camera-face";

/**
 * カメラの映像の面（キオスクも、クライアントも、この形。部屋の面と入れ替わる。行き先は、その部屋が選ばれたまま）。
 *   見出し … カメラの名前。上に、部屋の面へ戻る「〈部屋〉」。右に、いちばんしてほしい事（主役）を 1 つ:
 *            その部屋に呼べるタブレットがあれば「〈部屋〉 を呼ぶ」、無ければ「ほかの部屋に知らせる」（放送を開く）
 *   映像   … 見えている高さに入る大きさ（16:9）。細い線の枠に、ぴったり入れる。首振りできるカメラは、
 *            映像の 4 つの辺のまん中に、小さな矢印（台は置かない）
 *   帯     … 映像のすぐ下の、同じ枠の中。左に「元の向き」（戻せるカメラだけ）、右に「音は聞こえません」。
 *            うまくいかなかった時は、枠の下に、その訳
 * 働き（首振り・呼べるか・呼ぶ）は `useCameraFace`、映像の窓と矢印は `CameraStage`。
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
  const { moving, homing, goHome, callable, callPending, callRoom, problem } = useCameraFace({
    camera,
    room,
    devices,
    selfDeviceId,
    calling,
    onClose,
  });
  return (
    <>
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
      <PageSection>
        <PageStage
          tools={
            // 元の向き（真ん中）へ戻す。戻せるカメラ（HA が、向きを数で決めて動かせると言っている）だけ
            camera.panTilt &&
            camera.panTiltHome && (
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
            )
          }
          note="音は聞こえません"
          notice={problem !== null && <Notice tone="danger">{errorMessage(problem)}</Notice>}
        >
          <CameraStage camera={camera} moving={moving} />
        </PageStage>
      </PageSection>
    </>
  );
}
