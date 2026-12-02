import { ACTIVITY_WORDS } from "../../calls/ongoing";
import { STATUS_WORDS, SWITCH_WORDS } from "../../status-words";
import {
  CameraIcon,
  LightIcon,
  MegaphoneIcon,
  PhoneIcon,
  PinIcon,
  PowerIcon,
} from "../../ui/icons";
import { StatusChip, StatusLamp } from "../../ui/Status";
import type { RoomStatus } from "./status";

/**
 * 部屋の、いまの様子の 1 行。言葉と、灯り・札の形で言う。キオスクのレールの行と、クライアントの部屋の一覧の行（`client/rows.tsx` の `RoomRow`）の
 * 両方が使う（部品は 1 つ。絵は `em` で書き、置いた所の字の大きさに合わせる）。「ここ」（`self`）は、端末（キオスク）にだけ出る。
 */
export function RoomStatusLine({ status }: { status: RoomStatus }) {
  switch (status.kind) {
    case "activity":
      return (
        <StatusChip
          tone="lamp"
          icon={status.activity === "broadcast" ? <MegaphoneIcon /> : <PhoneIcon />}
        >
          {ACTIVITY_WORDS[status.activity]}
        </StatusChip>
      );
    case "self":
      return (
        <StatusChip tone="plate" icon={<PinIcon />}>
          {STATUS_WORDS.here}
        </StatusChip>
      );
    case "callable":
      return (
        <>
          <StatusLamp state="lit" />
          {STATUS_WORDS.callable}
        </>
      );
    case "offline":
      return (
        <>
          <StatusLamp state="off" />
          {STATUS_WORDS.offline}
        </>
      );
    case "camera":
      return (
        <>
          <CameraIcon className="size-[1.25em] shrink-0" />
          カメラ
        </>
      );
    case "switch":
      return (
        <>
          {status.light ? (
            <LightIcon className="size-[1.25em] shrink-0" />
          ) : (
            <PowerIcon className="size-[1.25em] shrink-0" />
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
