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
 * 矢印を 1 つずつ重ねる（映像を、台で隠さない）。狭い窓では、映像の下に並べる。押すと、矢印と映像が、その向きへ少し寄る。
 * 動かす働き（`moving`）は、置く側が持つ。
 *   `look="chunky"`（既定。キオスク）… ぷっくりした丸いボタン。映像の窓が跳ねて出て、少し遅れて、ボタンが出る
 *   `look="flat"`（クライアント）    … 小さな四角の矢印。映像の窓は、角も縁も付けない（置く側の枠＝`PageStage` に、ぴったり入る）
 */
export function CameraStage({
  camera,
  moving,
  look = "chunky",
}: {
  camera: Camera;
  moving: ReturnType<typeof usePanTiltCamera>;
  look?: "chunky" | "flat";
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
  if (look === "flat") {
    return (
      <div className="@container relative overflow-hidden">
        <motion.div animate={video} className="animate-fade">
          <CameraView
            camera={camera}
            edgeControls={camera.panTilt}
            className="rounded-none! border-0!"
          />
        </motion.div>
        {camera.panTilt && (
          <PanTiltPad
            look="flat"
            camera={camera}
            moving={moving}
            onMove={nudge}
            className="animate-fade [animation-delay:240ms]"
          />
        )}
      </div>
    );
  }
  return (
    <div className="@container relative">
      <div className="animate-pop">
        <motion.div animate={video}>
          <CameraView camera={camera} edgeControls={camera.panTilt} />
        </motion.div>
      </div>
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
