import type { Camera, CameraPanTiltDirection } from "@comu/shared";
import type { ComponentType } from "react";
import { errorMessage } from "../messages";
import { usePanTiltCamera } from "../queries";
import { Button } from "../ui/Button";
import {
  CameraIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from "../ui/icons";
import { Notice } from "../ui/Notice";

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
 * カメラの首振り（上下左右）。十字に並べた 4 つのボタンで、押すたびに、その向きへ少し動く
 * （動いた様子は、上の映像で見る）。動かしている間は、ほかの向きを押せない。映せない間は、押せない。
 */
export function PanTiltPad({ camera }: { camera: Camera }) {
  const moving = usePanTiltCamera();
  const pending = moving.isPending ? moving.variables?.direction : undefined;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-col items-center text-center">
        <h3 className="font-display text-lg font-extrabold">向きを変える</h3>
        <p className="text-sm text-ink-soft">押すたびに、少しずつ動きます。</p>
      </div>
      <fieldset
        aria-label="カメラの向き"
        className="grid grid-cols-[repeat(3,4.5rem)] grid-rows-[repeat(3,4.5rem)] gap-1.5"
      >
        {ARROWS.map(({ direction, label, Icon, area }) => (
          <Button
            key={direction}
            className={`${area} size-full! min-h-0! rounded-full! p-0!`}
            aria-label={label}
            busy={pending === direction}
            disabled={!camera.available || (moving.isPending && pending !== direction)}
            onClick={() => moving.mutate({ cameraId: camera.id, direction })}
          >
            {pending !== direction && <Icon className="size-9 text-blue-ink" />}
          </Button>
        ))}
        {/* 真ん中は、カメラの印（押せない） */}
        <span
          aria-hidden="true"
          className="col-start-2 row-start-2 m-2 flex items-center justify-center rounded-full bg-well text-ink-soft"
        >
          <CameraIcon className="size-7" />
        </span>
      </fieldset>
      {moving.isError && <Notice tone="danger">{errorMessage(moving.error)}</Notice>}
    </div>
  );
}
