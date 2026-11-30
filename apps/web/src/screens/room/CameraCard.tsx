import type { Camera } from "@comu/shared";
import { useId } from "react";
import { Button } from "../../ui/Button";
import { CameraIcon, PanTiltIcon } from "../../ui/icons";
import { DeviceWell } from "../room-parts";
import { DeviceCard, SmallChip, StatusLamp, StatusWord } from "./card-parts";
import { FinderCorners } from "./device-pictures";

/**
 * 部屋の面の、カメラ 1 台の大きなカード。絵（のぞき窓の中のカメラ）・名前・いま映せるかと、「映す」。
 * 「映す」を押すと、部屋の面が、そのカメラの映像の面に替わる。映せない間は、押せない。
 */
export function CameraCard({
  camera,
  honey,
  breathe,
  wide,
  onOpen,
}: {
  camera: Camera;
  /** 「映す」が、この面の主役（黄）か（タブレットの無い部屋）。 */
  honey: boolean;
  /** 「映せます」の灯りが、息をするか。 */
  breathe: boolean;
  wide: boolean;
  onOpen: () => void;
}) {
  const nameId = useId();
  const statusId = useId();
  const lit = camera.available;

  return (
    <DeviceCard
      nameId={nameId}
      statusId={statusId}
      name={camera.name}
      wide={wide}
      well={
        <DeviceWell
          kind="camera"
          lit={lit}
          className={wide ? "h-40 w-full md:h-56 lg:h-full lg:min-h-80" : "h-40 w-full md:h-56"}
          pictureClassName={
            lit ? "h-24 w-auto md:h-36" : "h-24 w-auto opacity-60 transition-opacity md:h-36"
          }
        >
          <FinderCorners lit={lit} />
        </DeviceWell>
      }
      status={
        lit ? (
          <StatusWord
            id="on"
            after={camera.panTilt && <SmallChip icon={<PanTiltIcon />}>首振り</SmallChip>}
          >
            <StatusLamp state="lit" breathe={breathe} />
            映せます
          </StatusWord>
        ) : (
          <StatusWord id="off">
            <StatusLamp state="off" />
            <span className="text-ink-soft">いまは映せません</span>
          </StatusWord>
        )
      }
      actions={
        <Button
          variant={honey ? "primary" : "secondary"}
          size="xl"
          block
          shine={honey}
          className="px-5! max-md:min-h-touch-lg max-md:text-xl max-md:[--depth:0.34rem]"
          aria-label={`カメラ「${camera.name}」を映す`}
          disabled={!lit}
          onClick={onOpen}
        >
          <CameraIcon className="size-8 shrink-0 md:size-10" />
          映す
        </Button>
      }
    />
  );
}
