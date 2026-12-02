// 管理（「設定」の中）の部屋の組が使う物: 部屋につながるか・端末の行の様子。
import { type Camera, type Device, isTabletAppOutdated, type Room } from "@comu/shared";
import { ACTIVITY_WORDS } from "../calls/ongoing";
import { type CallReach, callReachOf } from "../calls/reach";
import { type Presence, useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { useActivity } from "../screens/OngoingCalls";
import { STATUS_WORDS } from "../status-words";
import { lastSeenText, offlineSinceText } from "../time";
import { cx } from "../ui/cx";
import { AlertIcon, MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { SmallChip, StatusChip, StatusWord } from "../ui/Status";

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
 * 部屋につながるかを、言葉で言う 1 行（表札の灯りの、言葉の方）。変わる時は、短く入れ替わる。
 * 分からない間も、行の高さは空けておく（つながった時に、下が動かないように）。
 */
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
    <p className={cx("min-h-7", className)}>
      <StatusWord id={reach === "unknown" && !lost ? "blank" : reach} quiet={reach !== "online"}>
        {reach === "online"
          ? STATUS_WORDS.callable
          : reach === "offline"
            ? STATUS_WORDS.offline
            : lost && STATUS_WORDS.unknown}
      </StatusWord>
    </p>
  );
}

/**
 * 端末がいまつながっているか（管理の面の行）。つながっていなければ、いつからか。分からない間は、最後につながった時だけ。
 * 通話の途中の端末は、していること（通話中・呼び出し中・放送中）を札で言う。
 * ひとりでに通話が始まる端末（自動で出る）は、後ろに札を添える。
 */
export function DeviceDetail({ device, presence }: { device: Device; presence: Presence }) {
  const activity = useActivity()(device.id);
  return (
    // 札は、言葉の横に入らなければ、下の段に回る
    <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
      <StatusWord id={activity ?? presence}>
        {activity !== null ? (
          <StatusChip
            tone="lamp"
            icon={activity === "broadcast" ? <MegaphoneIcon /> : <PhoneIcon />}
          >
            {ACTIVITY_WORDS[activity]}
          </StatusChip>
        ) : (
          // 長い言葉（「3 時間前から、つながっていません」）は、2 行に、同じ長さで分ける
          <span className="text-balance">
            {presence === "online"
              ? "つながっています"
              : presence === "offline"
                ? offlineSinceText(device.lastSeenAt)
                : lastSeenText(device.lastSeenAt)}
          </span>
        )}
      </StatusWord>
      {device.autoAnswer && <SmallChip icon={<PhoneIcon />}>自動で出る</SmallChip>}
      {/* アプリ（APK）が、画面が要る版より古い。入れ替えるのは管理者（端末の変更に、版が出る） */}
      {isTabletAppOutdated(device.appVersion) && (
        <SmallChip icon={<AlertIcon />}>{STATUS_WORDS.appOutdated}</SmallChip>
      )}
    </span>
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
