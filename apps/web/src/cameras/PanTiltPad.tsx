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

/**
 * 4 つの向きのボタン。どちらの形も、広い窓（入れ物が 42rem から）では、映像の辺のまん中に 1 つずつ置く。
 * `area` は、ぷっくりした形（キオスク）の場所: 狭い窓では、映像の下の、3×3 のます目の十字。
 * `edge` は、平らな形（クライアント）の場所: 狭い窓では、映像の下の 1 列の中の順（左・上・下・右）。
 */
const ARROWS: Array<{
  direction: CameraPanTiltDirection;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  area: string;
  edge: string;
}> = [
  {
    direction: "up",
    label: "上へ向ける",
    Icon: ChevronUpIcon,
    area: "col-start-2 row-start-1 @2xl:inset-x-0 @2xl:top-4 @2xl:mx-auto",
    edge: "order-2 @2xl:inset-x-0 @2xl:top-4 @2xl:mx-auto",
  },
  {
    direction: "left",
    label: "左へ向ける",
    Icon: ChevronLeftIcon,
    area: "col-start-1 row-start-2 @2xl:inset-y-0 @2xl:left-4 @2xl:my-auto",
    edge: "order-1 border-l-0 @2xl:inset-y-0 @2xl:left-4 @2xl:my-auto",
  },
  {
    direction: "right",
    label: "右へ向ける",
    Icon: ChevronRightIcon,
    area: "col-start-3 row-start-2 @2xl:inset-y-0 @2xl:right-4 @2xl:my-auto",
    edge: "order-4 @2xl:inset-y-0 @2xl:right-4 @2xl:my-auto",
  },
  {
    direction: "down",
    label: "下へ向ける",
    Icon: ChevronDownIcon,
    area: "col-start-2 row-start-3 @2xl:inset-x-0 @2xl:bottom-4 @2xl:mx-auto",
    edge: "order-3 @2xl:inset-x-0 @2xl:bottom-4 @2xl:mx-auto",
  },
];

/**
 * カメラの首振り（上下左右）の 4 つのボタン。押すたびに、その向きへ少し動く（動いた様子は、映像で見る）。
 * 押した矢印は、その向きへ少し寄って戻る。
 * 動かしている間は、どの向きも押せない（押した矢印だけは、明るいまま）。映せない間は、押せない。
 * 動かす働き（`moving`）は、置く側が持つ（うまくいかなかった知らせを、置く側が出すため）。
 *
 * 置き方: 広い窓（入れ物が 42rem から）では、映像の 4 つの辺のまん中に、1 つずつ重ねる（向けたい側の辺を押す。
 * 映像を、台で隠さない）。狭い窓では、映像を隠さないように、映像の下に並べる。
 * 置く側の入れ物に、`relative` と、コンテナクエリの `@container` が要る。
 *   `look="chunky"`（既定。キオスク）… ぷっくりした丸いボタン（広い窓は 4.75rem）。狭い窓では、映像の下に、十字に並べ、
 *                                      真ん中に、カメラの印（押せない）
 *   `look="flat"`（クライアント）    … 小さな四角の矢印（3.5rem）。狭い窓では、細い線で区切った 1 列（左・上・下・右）
 * 名前（「カメラの向き」「上へ向ける」…）と働きは、どちらも同じ。
 */
export function PanTiltPad({
  camera,
  moving,
  onMove,
  look = "chunky",
  className,
}: {
  camera: Camera;
  moving: ReturnType<typeof usePanTiltCamera>;
  /** 押した時（動き始める前）。映像を、同じ向きへ少し寄せるのに使う。 */
  onMove?: (direction: CameraPanTiltDirection) => void;
  look?: "chunky" | "flat";
  className?: string;
}) {
  const pending = moving.isPending ? moving.variables?.direction : undefined;
  // 押した回数（押すたびに、矢印の寄る動きを出し直す）
  const [presses, setPresses] = useState(0);
  const [last, setLast] = useState<CameraPanTiltDirection | null>(null);
  const press = (direction: CameraPanTiltDirection) => {
    setLast(direction);
    setPresses((count) => count + 1);
    onMove?.(direction);
    moving.mutate({ cameraId: camera.id, direction });
  };
  const nudgeOf = (direction: CameraPanTiltDirection) => {
    const step = PAN_TILT_STEP[direction];
    return {
      key: last === direction ? presses : 0,
      className: cx("flex", last === direction && "animate-nudge"),
      style: {
        "--nudge-x": `${step.x * 0.45}rem`,
        "--nudge-y": `${step.y * 0.45}rem`,
      } as CSSProperties,
    };
  };
  if (look === "flat") {
    return (
      <fieldset
        aria-label="カメラの向き"
        className={cx(
          "grid grid-cols-4 border-line border-t bg-surface",
          "@2xl:pointer-events-none @2xl:absolute @2xl:inset-0 @2xl:block @2xl:border-t-0 @2xl:bg-transparent",
          className,
        )}
      >
        {ARROWS.map(({ direction, label, Icon, edge }) => {
          const { key, ...nudge } = nudgeOf(direction);
          return (
            <button
              key={direction}
              type="button"
              className={cx(
                "pressable flex h-14 items-center justify-center border-line border-l text-frame-ink",
                "transition-[background-color,opacity] duration-150 hover:bg-frame-wash disabled:opacity-35",
                "@2xl:pointer-events-auto @2xl:absolute @2xl:size-14 @2xl:rounded-sm @2xl:border-l-0",
                "@2xl:bg-band/70 @2xl:text-on-band @2xl:hover:bg-band",
                edge,
                // 動かしている向きは、押せないが、暗くしない（動いていることを、矢印が見せる）
                pending === direction && "bg-frame-wash disabled:opacity-100 @2xl:bg-band",
              )}
              aria-label={label}
              aria-busy={pending === direction || undefined}
              disabled={!camera.available || moving.isPending}
              onClick={() => press(direction)}
            >
              <span key={key} {...nudge}>
                <Icon className="size-7 @2xl:size-8" />
              </span>
            </button>
          );
        })}
      </fieldset>
    );
  }
  return (
    <fieldset
      aria-label="カメラの向き"
      className={cx(
        // 狭い窓: 映像の下の十字（押す所 3.5rem）。広い窓: 映像の全体に重ね、ボタンを辺へ置く
        "mx-auto mt-4 grid w-fit grid-cols-[repeat(3,3.5rem)] grid-rows-[repeat(3,3.5rem)] gap-1",
        "@2xl:pointer-events-none @2xl:absolute @2xl:inset-0 @2xl:m-0 @2xl:block @2xl:w-auto",
        className,
      )}
    >
      {ARROWS.map(({ direction, label, Icon, area }) => {
        const { key, ...nudge } = nudgeOf(direction);
        return (
          <Button
            key={direction}
            className={cx(
              area,
              "size-full! min-h-0! rounded-full! p-0!",
              "@2xl:pointer-events-auto @2xl:absolute! @2xl:size-19!",
              // 動かしている向きは、押せないが、暗くしない（動いていることを、矢印が見せる）
              pending === direction && "disabled:opacity-100!",
            )}
            aria-label={label}
            aria-busy={pending === direction || undefined}
            disabled={!camera.available || moving.isPending}
            onClick={() => press(direction)}
          >
            <span key={key} {...nudge}>
              <Icon className="size-8 text-frame-ink @2xl:size-11" />
            </span>
          </Button>
        );
      })}
      {/* 狭い窓の十字の真ん中は、カメラの印（押せない。ボタンに見えないよう、台も縁も付けない） */}
      <span
        aria-hidden="true"
        className="col-start-2 row-start-2 flex items-center justify-center text-ink-soft opacity-70 @2xl:hidden"
      >
        <CameraIcon className="size-6" />
      </span>
    </fieldset>
  );
}
