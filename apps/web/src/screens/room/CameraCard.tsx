import type { Camera } from "@comu/shared";
import { useId } from "react";
import { STATUS_WORDS } from "../../status-words";
import { Button } from "../../ui/Button";
import { CameraIcon, PanTiltIcon } from "../../ui/icons";
import { ObjectCard } from "../../ui/ObjectCard";
import { Picture } from "../../ui/Picture";
import { SmallChip, StatusLamp, StatusWord } from "../../ui/Status";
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
  /** 「映せる」の灯りが、息をするか。 */
  breathe: boolean;
  wide: boolean;
  onOpen: () => void;
}) {
  const nameId = useId();
  const statusId = useId();
  const lit = camera.available;

  return (
    <ObjectCard
      nameId={nameId}
      statusId={statusId}
      name={camera.name}
      wide={wide}
      lit={lit}
      picture={<Picture kind="camera" lit={lit} className="h-[64%] w-auto" />}
      overlay={<FinderCorners lit={lit} />}
      status={
        lit ? (
          <StatusWord
            id="on"
            after={camera.panTilt && <SmallChip icon={<PanTiltIcon />}>首振り</SmallChip>}
          >
            <StatusLamp state="lit" breathe={breathe} />
            {STATUS_WORDS.watchable}
          </StatusWord>
        ) : (
          <StatusWord id="off" quiet>
            <StatusLamp state="off" />
            {STATUS_WORDS.unwatchable}
          </StatusWord>
        )
      }
      actions={
        <Button
          variant={honey ? "primary" : "secondary"}
          size="big"
          block
          shine={honey}
          aria-label={`カメラ「${camera.name}」を映す`}
          disabled={!lit}
          onClick={onOpen}
        >
          <CameraIcon />
          映す
        </Button>
      }
    />
  );
}
