import type { Camera, CameraPanTiltDirection } from "@comu/shared";
import type { ComponentType } from "react";
import type { usePanTiltCamera } from "../queries";
import { cx } from "../ui/cx";
import { IconButton } from "../ui/IconButton";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon } from "../ui/icons";

/** 押した向き。映像が、その向きへ少し寄る。 */
export const PAN_TILT_STEP: Record<CameraPanTiltDirection, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * 4 つの向きのボタン。広い窓（入れ物が 42rem から）では、映像の辺のまん中に 1 つずつ置く。
 * `edge` は、狭い窓での、映像の下の 1 列の中の順（左・上・下・右）と、広い窓での場所。
 */
const ARROWS: Array<{
  direction: CameraPanTiltDirection;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  edge: string;
}> = [
  {
    direction: "up",
    label: "上へ向ける",
    Icon: ChevronUpIcon,
    edge: "order-2 @2xl:inset-x-0 @2xl:top-4 @2xl:mx-auto",
  },
  {
    direction: "left",
    label: "左へ向ける",
    Icon: ChevronLeftIcon,
    edge: "order-1 @2xl:inset-y-0 @2xl:left-4 @2xl:my-auto",
  },
  {
    direction: "right",
    label: "右へ向ける",
    Icon: ChevronRightIcon,
    edge: "order-4 @2xl:inset-y-0 @2xl:right-4 @2xl:my-auto",
  },
  {
    direction: "down",
    label: "下へ向ける",
    Icon: ChevronDownIcon,
    edge: "order-3 @2xl:inset-x-0 @2xl:bottom-4 @2xl:mx-auto",
  },
];

/**
 * カメラの首振り（上下左右）の 4 つのボタン。押すたびに、その向きへ少し動く（動いた様子は、映像で見る）。
 * 動かしている間は、どの向きも押せない（押した矢印だけは、明るいまま）。映せない間は、押せない。
 * 動かす働き（`moving`）は、置く側が持つ（うまくいかなかった知らせを、置く側が出すため）。
 *
 * 置き方: 広い窓（入れ物が 42rem から）では、映像の 4 つの辺のまん中に、1 つずつ重ねる（向けたい側の辺を押す。
 * 映像を、台で隠さない）。狭い窓では、映像を隠さないように、映像のすぐ下に 1 列（左・上・下・右）で並べる。
 * 置く側の入れ物に、`relative` と、コンテナクエリの `@container` が要る。
 * 形は、丸いガラスの矢印（`ui/IconButton`。3.5rem。壁のタブレットでは 4rem。iOS の「ホーム」のカメラの形）。
 * ガラスは、映像（WebRTC の `<video>`）を映さず、映像の窓の地の色を映す: 明るい画面では、白いガラスに濃い矢印、
 * 暗い画面では、暗いガラスに白い矢印（どちらも、映像の上で、丸い形が見える）。押した時の動きは、ガラスのふくらみ（ライブラリがする）。
 * キオスクとクライアントで、同じ部品（大きさだけを、部品が、側の印で変える）。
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
  const press = (direction: CameraPanTiltDirection) => {
    onMove?.(direction);
    moving.mutate({ cameraId: camera.id, direction });
  };
  return (
    <fieldset
      aria-label="カメラの向き"
      className={cx(
        // 狭い窓: 映像のすぐ下の 1 列（ガラスどうしは、8px より近づけない）
        "flex items-center justify-center gap-3 px-3 pt-3",
        "@2xl:pointer-events-none @2xl:absolute @2xl:inset-0 @2xl:block @2xl:p-0",
        className,
      )}
    >
      {ARROWS.map(({ direction, label, Icon, edge }) => (
        <IconButton
          key={direction}
          label={label}
          aria-busy={pending === direction || undefined}
          disabled={!camera.available || moving.isPending}
          onClick={() => press(direction)}
          className={cx("@2xl:pointer-events-auto @2xl:absolute", edge)}
        >
          <Icon />
        </IconButton>
      ))}
    </fieldset>
  );
}
