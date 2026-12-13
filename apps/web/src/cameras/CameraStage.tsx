import type { Camera, CameraPanTiltDirection } from "@comu/shared";
import { motion, useAnimationControls } from "motion/react";
import type { usePanTiltCamera } from "../queries";
import { CameraView } from "./CameraView";
import { PAN_TILT_STEP, PanTiltPad } from "./PanTiltPad";

/** 映像が、押した向きへ寄る長さ（rem）。ほんの少し。 */
const VIDEO_NUDGE = 0.45;

/**
 * カメラの面の、映像の窓と、首振りのボタン（キオスクとクライアントの、どちらのカメラの面も使う）。
 * 映像は、置いた所の幅いっぱいの 16:9。首振りできるカメラは、広い窓では、映像の 4 つの辺のまん中に、
 * 丸いガラスの矢印を 1 つずつ重ねる（映像を、台で隠さない）。狭い窓では、映像の下に並べる。押すと、映像が、その向きへ少し寄る。
 * 動かす働き（`moving`）は、置く側が持つ。映像の窓は、縁を付けず、上の角だけを、面と同じ丸みにする
 * （置く側の枠＝`PageStage` の上に、ぴったり入る。下は、その枠の細い帯に続く）。
 * 音（`sound`・`onAudio`）は、`CameraView` へそのまま渡す（「音を出す」は、置く側の帯にある）。
 */
export function CameraStage({
  camera,
  moving,
  sound,
  onAudio,
}: {
  camera: Camera;
  moving: ReturnType<typeof usePanTiltCamera>;
  sound?: boolean;
  onAudio?: (audio: boolean) => void;
}) {
  const video = useAnimationControls();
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
  return (
    <div className="@container relative overflow-hidden rounded-t-card">
      <motion.div animate={video} className="animate-fade">
        <CameraView
          camera={camera}
          edgeControls={camera.panTilt}
          sound={sound}
          onAudio={onAudio}
          framed={false}
        />
      </motion.div>
      {camera.panTilt && (
        <PanTiltPad
          camera={camera}
          moving={moving}
          onMove={nudge}
          className="animate-fade [animation-delay:240ms]"
        />
      )}
    </div>
  );
}
