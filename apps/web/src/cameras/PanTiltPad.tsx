import type { Camera, CameraPanTiltDirection } from "@comu/shared";
import { type ComponentType, type CSSProperties, useState } from "react";
import type { usePanTiltCamera } from "../queries";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import {
  CameraIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from "../ui/icons";

/** 押した向き。矢印と映像が、その向きへ少し寄る。 */
export const PAN_TILT_STEP: Record<CameraPanTiltDirection, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** 十字の 4 つのボタン。`area` は、3×3 のます目の中の場所。 */
const ARROWS: Array<{
  direction: CameraPanTiltDirection;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  area: string;
}> = [
  { direction: "up", label: "上へ向ける", Icon: ChevronUpIcon, area: "col-start-2 row-start-1" },
  {
    direction: "left",
    label: "左へ向ける",
    Icon: ChevronLeftIcon,
    area: "col-start-1 row-start-2",
  },
  {
    direction: "right",
    label: "右へ向ける",
    Icon: ChevronRightIcon,
    area: "col-start-3 row-start-2",
  },
  {
    direction: "down",
    label: "下へ向ける",
    Icon: ChevronDownIcon,
    area: "col-start-2 row-start-3",
  },
];

/**
 * カメラの首振り（上下左右）。丸い台に、十字に並べた 4 つの大きなボタン。押すたびに、その向きへ少し動く
 * （動いた様子は、映像で見る）。押した矢印は、その向きへ少し寄って戻る。
 * 動かしている間は、どの向きも押せない（押した矢印だけは、明るいまま）。映せない間は、押せない。
 * 真ん中は、カメラの印（押せない）。
 * 動かす働き（`moving`）は、置く側が持つ（うまくいかなかった知らせを、置く側が出すため）。
 * 台の色と置き場所（映像に重ねるか、映像の下か）は、置く側が `className` で決める。
 */
export function PanTiltPad({
  camera,
  moving,
  onMove,
  className,
}: {
  camera: Camera;
  moving: ReturnType<typeof usePanTiltCamera>;
  /** 押した時（動き始める前）。映像を、同じ向きへ少し寄せるのに使う。 */
  onMove?: (direction: CameraPanTiltDirection) => void;
  className?: string;
}) {
  const pending = moving.isPending ? moving.variables?.direction : undefined;
  // 押した回数（押すたびに、矢印の寄る動きを出し直す）
  const [presses, setPresses] = useState(0);
  const [last, setLast] = useState<CameraPanTiltDirection | null>(null);
  return (
    <fieldset
      aria-label="カメラの向き"
      className={cx(
        "grid w-fit grid-cols-[repeat(3,4.75rem)] grid-rows-[repeat(3,4.75rem)] gap-1 rounded-full p-3",
        className,
      )}
    >
      {ARROWS.map(({ direction, label, Icon, area }) => {
        const step = PAN_TILT_STEP[direction];
        return (
          <Button
            key={direction}
            className={cx(
              area,
              "size-full! min-h-0! rounded-full! p-0!",
              // 動かしている向きは、押せないが、暗くしない（動いていることを、矢印が見せる）
              pending === direction && "disabled:opacity-100!",
            )}
            aria-label={label}
            aria-busy={pending === direction || undefined}
            disabled={!camera.available || moving.isPending}
            onClick={() => {
              setLast(direction);
              setPresses((count) => count + 1);
              onMove?.(direction);
              moving.mutate({ cameraId: camera.id, direction });
            }}
          >
            <span
              key={last === direction ? presses : 0}
              className={cx("flex", last === direction && "animate-nudge")}
              style={
                {
                  "--nudge-x": `${step.x * 0.45}rem`,
                  "--nudge-y": `${step.y * 0.45}rem`,
                } as CSSProperties
              }
            >
              <Icon className="size-11 text-frame-ink" />
            </span>
          </Button>
        );
      })}
      {/* 真ん中は、カメラの印（押せない。ボタンに見えないよう、台も縁も付けない） */}
      <span
        aria-hidden="true"
        className="col-start-2 row-start-2 flex items-center justify-center opacity-70"
      >
        <CameraIcon className="size-8" />
      </span>
    </fieldset>
  );
}
