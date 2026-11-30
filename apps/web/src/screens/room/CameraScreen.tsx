import type { Camera, CameraPanTiltDirection, Device, Room } from "@comu/shared";
import { motion, useAnimationControls } from "motion/react";
import type { useStartCall } from "../../calls/CallProvider";
import { CameraView } from "../../cameras/CameraView";
import { PAN_TILT_STEP, PanTiltPad } from "../../cameras/PanTiltPad";
import { errorMessage } from "../../messages";
import { usePanTiltCamera } from "../../queries";
import { usePresence } from "../../realtime/RealtimeProvider";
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
import { useActivity } from "../OngoingCalls";

/** 映像が、押した向きへ寄る長さ（rem）。ほんの少し。 */
const VIDEO_NUDGE = 0.45;

/**
 * カメラの映像の面（部屋の面と入れ替わる。レールでは、その部屋が選ばれたまま）。
 *   見出し … 部屋の表札・カメラの名前・「首振り」の印。右に「とじる」（部屋の面へ戻る）
 *   映像   … 入る限り大きく（16:9）。首振りできるカメラは、広い画面では映像の右下に、十字のボタンの丸い台を重ねる
 *            （狭い画面では、映像の下）。押すと、矢印と映像が、その向きへ少し寄る
 *   下の段 … 「音は聞こえません」と、いちばんしてほしい事（黄）を 1 つ:
 *            その部屋に呼べるタブレットがあれば「〈部屋〉を呼ぶ」、無ければ「ほかの部屋に知らせる」（放送を開く）
 * 映像の窓が跳ねて出て、少し遅れて十字の台が滑って出る。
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
  const moving = usePanTiltCamera();
  const video = useAnimationControls();
  const presenceOf = usePresence();
  const activityOf = useActivity();
  // この画面から始めた通話の印（`useStartCall` の失敗を、この画面にだけ出す）
  const where = `camera:${camera.id}`;
  // 呼べる: この端末のほかに、つながっていて、通話の途中でないタブレットが、その部屋にある
  const callable = devices.some(
    (device) =>
      device.id !== selfDeviceId &&
      presenceOf(device.id) === "online" &&
      activityOf(device.id) === null,
  );
  const callFailure = calling.failure?.where === where ? calling.failure.error : null;
  const problem = moving.isError ? moving.error : callFailure;
  const homing = moving.isPending && moving.variables?.direction === "home";

  const nudge = (direction: CameraPanTiltDirection) => {
    const { x, y } = PAN_TILT_STEP[direction];
    // 動きは px で渡す（根の字の大きさ＝文字サイズに合わせる）
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const step = VIDEO_NUDGE * rem;
    void video.start({
      x: [0, x * step, 0],
      y: [0, y * step, 0],
      transition: { duration: 0.42, times: [0, 0.3, 1], ease: "easeOut" },
    });
  };

  const callRoom = async () => {
    const started = await calling.start(where, {
      kind: "call",
      target: { type: "rooms", roomIds: [room.id] },
    });
    // 通話の画面に替わる。映像は止めて、通話が終わったら、部屋の面に戻る
    if (started) onClose();
  };

  return (
    // 映像を、見出しと下の段を除いた高さに入る大きさにする（16:9）。見出しと下の段も、映像の幅にそろえる
    <div className="mx-auto flex w-full max-w-[max(20rem,calc((100dvh_-_17rem)*16/9))] flex-col gap-4">
      {/* 広い画面では 1 行（入らない時は、「首振り」がカメラの名前の下へ回る）。狭い画面では、名前が 2 行目 */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 lg:flex-nowrap">
        <Plate size="hero" className="shrink-0 max-md:text-2xl! lg:text-3xl!">
          {room.name}
        </Plate>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 max-lg:order-last max-lg:basis-full">
          <h1 className="min-w-0 font-display text-xl font-extrabold md:text-2xl">{camera.name}</h1>
          {camera.panTilt && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border-[0.09rem] border-line bg-surface py-0.5 pr-3 pl-2 font-display text-lg font-bold text-ink md:text-xl">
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

      <div className="@container relative">
        <div className="animate-pop">
          <motion.div animate={video}>
            <CameraView camera={camera} besidePad={camera.panTilt} />
          </motion.div>
        </div>
        {camera.panTilt && (
          <>
            <PanTiltPad
              camera={camera}
              moving={moving}
              onMove={nudge}
              className={
                "mx-auto mt-4 animate-slide bg-well text-ink-soft [animation-delay:240ms] " +
                "@2xl:absolute @2xl:right-5 @2xl:bottom-5 @2xl:m-0 @2xl:bg-band/75 @2xl:text-on-band"
              }
            />
            <p className="mt-2 text-center text-ink-soft @2xl:hidden">押すたびに、少し動きます</p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-4 md:flex-1 md:flex-row md:items-center">
          {/* 元の向き（真ん中）へ戻す。戻せるカメラ（HA が、向きを数で決めて動かせると言っている）だけ */}
          {camera.panTilt && camera.panTiltHome && (
            <Button
              size="lg"
              className="shrink-0 animate-slide [animation-delay:320ms] max-md:w-full"
              aria-label="元の向きに戻す"
              busy={homing}
              disabled={!camera.available || moving.isPending}
              onClick={() => moving.mutate({ cameraId: camera.id, direction: "home" })}
            >
              {!homing && <RecenterIcon className="size-7 shrink-0" />}
              元の向き
            </Button>
          )}
          {problem !== null ? (
            <Notice tone="danger">{errorMessage(problem)}</Notice>
          ) : (
            <p className="flex items-center gap-2.5 text-lg font-bold text-ink-soft md:text-xl">
              <SpeakerOffIcon className="size-8 shrink-0" />
              音は聞こえません
            </p>
          )}
        </div>
        {(callable || onBroadcast) && (
          // 呼べるようになった・なくなった時は、入れ替わった黄のボタンが跳ねて出る
          <div
            key={callable ? "call" : "broadcast"}
            className="flex shrink-0 animate-pop [animation-delay:200ms] max-md:flex-col"
          >
            {callable ? (
              <Button
                variant="primary"
                size="xl"
                shine
                className="max-md:min-h-touch-lg max-md:w-full max-md:text-xl"
                aria-label={`「${room.name}」を呼び出す`}
                busy={calling.pending === where}
                disabled={calling.busy}
                onClick={callRoom}
              >
                {calling.pending !== where && <PhoneIcon className="size-9 shrink-0" />}
                {room.name} を呼ぶ
              </Button>
            ) : (
              <Button
                variant="primary"
                size="xl"
                shine
                className="max-md:min-h-touch-lg max-md:w-full max-md:text-xl"
                disabled={calling.busy}
                onClick={onBroadcast}
              >
                <MegaphoneIcon className="size-9 shrink-0" />
                ほかの部屋に知らせる
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
