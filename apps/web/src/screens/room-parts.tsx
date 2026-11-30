// 部屋の面の中身。部屋の面（room/RoomScreen）と、管理の面（Manage）で、同じ言葉・同じ印を使う。
import type { Camera, Device, Room } from "@comu/shared";
import { type ReactNode, useRef } from "react";
import { ACTIVITY_WORDS } from "../calls/ongoing";
import { type CallReach, callReachOf } from "../calls/reach";
import { useRoomImage } from "../queries";
import { type Presence, useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { lastSeenText, offlineSinceText } from "../time";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { CameraIcon, TabletIcon } from "../ui/icons";
import { ListRow } from "../ui/ListRow";
import { Stagger, Swap } from "../ui/motion";
import { Picture } from "../ui/Picture";
import type { PlateLamp } from "../ui/Plate";
import { RoomPhoto } from "../ui/RoomPhoto";
import { RoomPicture } from "../ui/RoomPicture";
import { useActivity } from "./OngoingCalls";

export const ROOM_LAMP: Record<Presence, PlateLamp> = {
  online: "lit",
  offline: "unlit",
  unknown: "unknown",
};

/** 部屋のいまの様子。`reach` は、その部屋につながるか。`callReach` は、この画面から呼び出せるか。 */
export function useRoomState(
  devices: Device[],
  selfDeviceId?: string,
): { reach: Presence; presences: Presence[]; callReach: CallReach; lost: boolean } {
  const presenceOf = usePresence();
  const lost = useConnectionLost();
  const presences = devices.map((device) => presenceOf(device.id));
  // 端末が無い部屋は、サーバーに聞かなくても、つながらないと分かる
  const reach: Presence =
    devices.length === 0
      ? "offline"
      : presences.includes("online")
        ? "online"
        : presences.includes("unknown")
          ? "unknown"
          : "offline";
  // 呼び出せるかは、自分（この画面のタブレット）を除いて決める
  return { reach, presences, callReach: callReachOf(devices, presenceOf, selfDeviceId), lost };
}

/**
 * 部屋の絵のくぼみ。つながる部屋は、明かりが点いたように、あたたかい色になり、絵の中の灯りも点く。
 * 点いた時に、絵が 1 度だけ跳ねる（最初から点いている時は、動かさない）。
 * 管理者が画像を入れた部屋は、絵の代わりに、その画像がくぼみをいっぱいに埋める（つながらない間は、薄くなる）。
 * 大きさは、置く側が決める（`className` はくぼみ、`pictureClassName` は絵）。
 */
export function RoomWell({
  room,
  lit,
  className,
  pictureClassName,
}: {
  room: Pick<Room, "id" | "name" | "imageVersion">;
  lit: boolean;
  className?: string;
  pictureClassName?: string;
}) {
  const image = useRoomImage(room);
  const seen = useRef({ lit, changed: false });
  if (seen.current.lit !== lit) seen.current = { lit, changed: true };
  return (
    <div
      className={cx(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-md",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute inset-0 bg-sun-wash transition-opacity duration-500",
          lit ? "opacity-100" : "opacity-0",
        )}
      />
      {image === undefined ? (
        <span className={cx("relative flex", lit && seen.current.changed && "animate-hop")}>
          <RoomPicture name={room.name} lit={lit} className={pictureClassName} />
        </span>
      ) : (
        <RoomPhoto src={image} lit={lit} />
      )}
    </div>
  );
}

/**
 * 端末（タブレット・カメラ）の絵のくぼみ。つながっている（映せる）間は、部屋の絵と同じく、あたたかい色になり、絵の灯りが点く。
 * 点いた時に、絵が 1 度だけ跳ねる（最初から点いている時は、動かさない）。
 * `picture` を渡すと、決まった絵の代わりに、それを描く（部屋の面の、大きなカードの絵）。`children` は、絵の上に重ねる物。
 * 大きさは、置く側が決める（`className` はくぼみ、`pictureClassName` は絵）。
 */
export function DeviceWell({
  kind,
  lit,
  className,
  pictureClassName,
  picture,
  children,
}: {
  kind: "tablet" | "camera";
  lit: boolean;
  className?: string;
  pictureClassName?: string;
  picture?: ReactNode;
  children?: ReactNode;
}) {
  const seen = useRef({ lit, changed: false });
  if (seen.current.lit !== lit) seen.current = { lit, changed: true };
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-well",
        className,
      )}
    >
      <span
        className={cx(
          "absolute inset-0 bg-sun-wash transition-opacity duration-500",
          lit ? "opacity-100" : "opacity-0",
        )}
      />
      <span
        // 点くたびに、跳ね直す
        key={lit ? "lit" : "unlit"}
        className={cx(
          "relative flex items-center justify-center",
          lit && seen.current.changed && "animate-hop",
        )}
      >
        {picture ?? <Picture kind={kind} lit={lit} className={pictureClassName} />}
      </span>
      {children}
    </span>
  );
}

/** カメラが、いま映せるか。首振りできるカメラは、そのことも言う。 */
export function CameraDetail({ camera }: { camera: Camera }) {
  return (
    <Swap id={camera.available ? "on" : "off"}>
      {camera.available ? (
        <span className="font-bold text-ink">
          映せます{camera.panTilt && <span className="font-normal text-ink-soft">・首振り</span>}
        </span>
      ) : (
        "いまは映せません"
      )}
    </Swap>
  );
}

/** 部屋につながるかを、言葉で言う 1 行。変わる時は、短く入れ替わる。 */
export function ReachLine({
  reach,
  lost,
  className,
}: {
  reach: Presence;
  lost: boolean;
  className?: string;
}) {
  return (
    // 分からない間も、行の高さは空けておく（つながった時に、下が動かないように）
    <p
      className={cx(
        "min-h-6 text-sm leading-6",
        reach === "online" ? "font-bold text-ink" : "text-ink-soft",
        className,
      )}
    >
      <Swap id={reach === "unknown" && !lost ? "blank" : reach}>
        {reach === "online"
          ? "いま、つながります"
          : reach === "offline"
            ? "いまは、つながりません"
            : lost && "いまは分かりません"}
      </Swap>
    </p>
  );
}

/** その部屋の端末の行。`onEditDevice` を渡すと、行の端に「変更」が出る（管理者だけ）。 */
export function DeviceRows({
  devices,
  presences,
  selfDeviceId,
  onEditDevice,
}: {
  devices: Device[];
  presences: Presence[];
  selfDeviceId?: string;
  onEditDevice?: (device: Device) => void;
}) {
  return (
    <Stagger as="ul" className="flex flex-col gap-2">
      {devices.map((device, index) => {
        const presence = presences[index] ?? "unknown";
        return (
          <ListRow
            key={device.id}
            icon={<DeviceIcon presence={presence} />}
            title={device.name}
            detail={<DeviceDetail device={device} presence={presence} />}
            badge={
              <>
                {device.id === selfDeviceId && (
                  <span className="rounded-full bg-frame px-2.5 py-0.5 font-display text-sm font-extrabold text-on-frame">
                    この端末
                  </span>
                )}
                {/* 管理の面では、ひとりでに通話が始まる端末が分かるようにする */}
                {onEditDevice && device.autoAnswer && (
                  <span className="rounded-full border-[0.09rem] border-lamp bg-lamp-wash px-2.5 py-0.5 font-display text-sm font-extrabold">
                    自動で出る
                  </span>
                )}
              </>
            }
            action={
              onEditDevice && (
                <Button
                  variant="quiet"
                  className="px-4!"
                  aria-label={`端末「${device.name}」を変更`}
                  onClick={() => onEditDevice(device)}
                >
                  変更
                </Button>
              )
            }
          />
        );
      })}
    </Stagger>
  );
}

/** タブレットの印。つながっている端末は、画面に灯りが点く。 */
function DeviceIcon({ presence }: { presence: Presence }) {
  return (
    <span
      className={cx(
        "transition-colors duration-500",
        presence === "online" ? "text-ink" : "text-ink-soft",
      )}
    >
      <TabletIcon
        className="size-7 shrink-0"
        screen={presence === "online" ? "lit" : presence === "offline" ? "off" : "unknown"}
      />
    </span>
  );
}

/**
 * 端末がいまつながっているか。つながっていなければ、いつからか。分からない間は、最後につながった時だけ。
 * 通話の途中の端末は、していること（通話中・呼び出し中・放送中）を言う。
 */
export function DeviceDetail({ device, presence }: { device: Device; presence: Presence }) {
  const activity = useActivity()(device.id);
  return (
    <Swap id={activity ?? presence}>
      {activity !== null ? (
        <span className="font-bold text-ink">{ACTIVITY_WORDS[activity]}</span>
      ) : presence === "online" ? (
        <span className="font-bold text-ink">つながっています</span>
      ) : presence === "offline" ? (
        offlineSinceText(device.lastSeenAt)
      ) : (
        lastSeenText(device.lastSeenAt)
      )}
    </Swap>
  );
}

/** その部屋の端末。 */
export function devicesOf(devices: Device[], room: Room): Device[] {
  return devices.filter((device) => device.roomId === room.id);
}

/** その部屋のカメラ。 */
export function camerasOf(cameras: Camera[], room: Room): Camera[] {
  return cameras.filter((camera) => camera.roomId === room.id);
}

/**
 * その部屋のカメラの行（管理の面）。Home Assistant のどのカメラかと、いま映せるかを言い、行の端に「変更」。
 */
export function CameraRows({
  cameras,
  onEditCamera,
}: {
  cameras: Camera[];
  onEditCamera: (camera: Camera) => void;
}) {
  return (
    <Stagger as="ul" aria-label="カメラ" className="flex flex-col gap-2">
      {cameras.map((camera) => {
        return (
          <ListRow
            key={camera.id}
            icon={<CameraIcon className="size-7 shrink-0 text-ink" />}
            title={camera.name}
            detail={`${camera.entityId}${camera.available ? "" : "・いまは映せません"}`}
            action={
              <Button
                variant="quiet"
                className="px-4!"
                aria-label={`カメラ「${camera.name}」を変更`}
                onClick={() => onEditCamera(camera)}
              >
                変更
              </Button>
            }
          />
        );
      })}
    </Stagger>
  );
}
