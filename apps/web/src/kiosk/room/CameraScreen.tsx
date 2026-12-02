import type { Camera, Device, Room } from "@comu/shared";
import type { useStartCall } from "../../calls/CallProvider";
import { CameraStage } from "../../cameras/CameraStage";
import { errorMessage } from "../../messages";
import { useCameraFace } from "../../screens/room/use-camera-face";
import { Button } from "../../ui/Button";
import {
  CloseIcon,
  MegaphoneIcon,
  PanTiltIcon,
  PhoneIcon,
  RecenterIcon,
  SpeakerOffIcon,
} from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { Plate } from "../../ui/Plate";

/**
 * キオスクの、カメラの映像の面（クライアントの物は `client/ClientCamera.tsx`。部屋の面と入れ替わる。レールでは、その部屋が選ばれたまま）。
 *   見出し … 部屋の表札・カメラの名前・「首振り」の印。右に「とじる」（部屋の面へ戻る）
 *   映像   … 入る限り大きく（16:9）。首振りできるカメラは、広い画面では、映像の 4 つの辺のまん中に、丸い矢印のボタンを
 *            1 つずつ重ねる（向けたい側の辺を押す。狭い画面では、映像の下に、十字に並べる）。押すと、矢印と映像が、その向きへ少し寄る
 *   下の段 … 「音は聞こえません」と、いちばんしてほしい事（黄）を 1 つ:
 *            その部屋に呼べるタブレットがあれば「〈部屋〉を呼ぶ」、無ければ「ほかの部屋に知らせる」（放送を開く）
 * 映像の窓が跳ねて出て、少し遅れて、矢印のボタンが出る。
 */
export function CameraScreen({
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
  /** その部屋のタブレット（映像の下から、その部屋を呼べる）。 */
  devices: Device[];
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  /** 部屋の面へ戻る。 */
  onClose: () => void;
  /** 「ほかの部屋に知らせる」（タブレットの無い部屋のカメラ）。 */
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
    // 映像を、見出しと下の段を除いた高さに入る大きさにする（16:9）。見出しと下の段も、映像の幅にそろえる
    <div className="mx-auto flex w-full max-w-[max(20rem,calc((100dvh_-_17rem)*16/9))] flex-col gap-4">
      {/* 広い画面では 1 行（入らない時は、「首振り」がカメラの名前の下へ回る）。狭い画面では、名前が 2 行目 */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 lg:flex-nowrap">
        <Plate size="hero" className="min-w-0 text-2xl! lg:text-3xl!">
          {room.name}
        </Plate>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 max-lg:order-last max-lg:basis-full">
          <h1 className="min-w-0 font-display text-2xl font-extrabold">{camera.name}</h1>
          {camera.panTilt && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border-[0.09rem] border-line bg-surface py-0.5 pr-3 pl-2 font-display text-xl font-bold text-ink">
              <PanTiltIcon className="size-6 shrink-0 text-ink-soft" />
              首振り
            </span>
          )}
        </div>
        <Button size="lg" className="ml-auto shrink-0 px-6!" aria-label="閉じる" onClick={onClose}>
          <CloseIcon className="size-7 shrink-0" />
          とじる
        </Button>
      </header>

      <CameraStage camera={camera} moving={moving} />

      {/* 縦に置いたタブレットでは、黄のボタンが、次の行（右）へ折り返す */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-auto flex-wrap items-center gap-x-4 gap-y-3">
          {/* 元の向き（真ん中）へ戻す。戻せるカメラ（HA が、向きを数で決めて動かせると言っている）だけ */}
          {camera.panTilt && camera.panTiltHome && (
            <Button
              className="shrink-0 animate-slide [animation-delay:320ms]"
              aria-label="元の向きに戻す"
              busy={homing}
              disabled={!camera.available || moving.isPending}
              onClick={goHome}
            >
              {!homing && <RecenterIcon className="size-6 shrink-0" />}
              元の向き
            </Button>
          )}
          {problem !== null ? (
            <Notice tone="danger">{errorMessage(problem)}</Notice>
          ) : (
            <p className="flex items-center gap-2 whitespace-nowrap text-xl font-bold text-ink-soft">
              <SpeakerOffIcon className="size-7 shrink-0" />
              音は聞こえません
            </p>
          )}
        </div>
        {(callable || onBroadcast) && (
          // 呼べるようになった・なくなった時は、入れ替わった黄のボタンが跳ねて出る
          <div
            key={callable ? "call" : "broadcast"}
            className="ml-auto flex shrink-0 animate-pop [animation-delay:200ms]"
          >
            {callable ? (
              <Button
                variant="primary"
                size="big"
                shine
                aria-label={`「${room.name}」を呼び出す`}
                busy={callPending}
                disabled={calling.busy}
                onClick={callRoom}
              >
                {!callPending && <PhoneIcon />}
                {room.name} を呼ぶ
              </Button>
            ) : (
              <Button
                variant="primary"
                size="big"
                shine
                disabled={calling.busy}
                onClick={onBroadcast}
              >
                <MegaphoneIcon />
                ほかの部屋に知らせる
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
