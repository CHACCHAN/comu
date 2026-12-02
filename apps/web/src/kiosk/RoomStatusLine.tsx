import { ACTIVITY_WORDS } from "../calls/ongoing";
import type { RoomStatus } from "../screens/room/status";
import { STATUS_WORDS, SWITCH_WORDS } from "../status-words";
import { CameraIcon, LightIcon, PhoneIcon, PinIcon, PowerIcon } from "../ui/icons";
import { RailChip, RailLamp } from "../ui/Rail";

/** 部屋の様子の 1 行（レールの項目）。言葉と、灯り・札の形で言う。 */
export function RoomStatusLine({ status }: { status: RoomStatus }) {
  switch (status.kind) {
    case "activity":
      return (
        <RailChip tone="lamp" icon={<PhoneIcon />}>
          {ACTIVITY_WORDS[status.activity]}
        </RailChip>
      );
    case "self":
      return (
        <RailChip tone="plate" icon={<PinIcon />}>
          {STATUS_WORDS.here}
        </RailChip>
      );
    case "callable":
      return (
        <>
          <RailLamp state="lit" />
          {STATUS_WORDS.callable}
        </>
      );
    case "offline":
      return (
        <>
          <RailLamp state="off" />
          {STATUS_WORDS.offline}
        </>
      );
    case "camera":
      return (
        <>
          <CameraIcon className="size-6 shrink-0" />
          カメラ
        </>
      );
    case "switch":
      return (
        <>
          {status.light ? (
            <LightIcon className="size-6 shrink-0" />
          ) : (
            <PowerIcon className="size-6 shrink-0" />
          )}
          {SWITCH_WORDS[status.light ? "light" : "switch"].noun}
        </>
      );
    case "empty":
      return STATUS_WORDS.empty;
    case "unknown":
      return STATUS_WORDS.unknown;
  }
}
