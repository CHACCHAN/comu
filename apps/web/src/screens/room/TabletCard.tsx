import type { Device, Room } from "@comu/shared";
import { useId } from "react";
import type { useStartCall } from "../../calls/CallProvider";
import { ACTIVITY_WORDS } from "../../calls/ongoing";
import { errorMessage } from "../../messages";
import { Button } from "../../ui/Button";
import { MegaphoneIcon, PhoneIcon, PinIcon, SpeakerIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { DeviceWell } from "../room-parts";
import { DeviceCard, StatusChip, StatusLamp, StatusWord } from "./card-parts";
import { TabletPicture } from "./device-pictures";
import { callReasonOf, canSoundOf, offlineSinceShort, type TabletState } from "./tablet-state";

/** 狭い画面では、ボタンを 1 段小さくして、横いっぱいにする。 */
const PHONE_BUTTON = "max-md:min-h-touch-lg max-md:w-full max-md:text-xl max-md:[--depth:0.34rem]";

/**
 * 部屋の面の、タブレット 1 台の大きなカード。絵（画面に部屋の絵）・名前・いまの様子の大きな 1 言と、
 * 「呼ぶ」（そのタブレット 1 台だけを呼び出す）と「音」（そのタブレットで効果音を鳴らす）。
 * 押せない時（この端末・つながらない・通話の途中・分からない）も、ボタンは同じ所に置いたまま押せなくし、理由を言う。
 */
export function TabletCard({
  device,
  room,
  state,
  calling,
  honey,
  breathe,
  wide,
  onSound,
}: {
  device: Device;
  room: Room;
  /** いまの様子（`tabletStateOf`）。 */
  state: TabletState;
  calling: ReturnType<typeof useStartCall>;
  /** 「呼ぶ」が、この面の主役（黄）か。 */
  honey: boolean;
  /** 「呼べます」の灯りが、息をするか（この面でいちばん見てほしい灯り）。 */
  breathe: boolean;
  wide: boolean;
  onSound: () => void;
}) {
  const nameId = useId();
  const statusId = useId();
  const canCall = state.kind === "callable";
  const pending = calling.pending === device.id;
  const failure = calling.failure?.where === device.id ? calling.failure.error : null;
  const lit = state.kind === "callable" || state.kind === "activity" || state.kind === "self";

  return (
    <DeviceCard
      nameId={nameId}
      statusId={statusId}
      name={device.name}
      wide={wide}
      well={
        <DeviceWell
          kind="tablet"
          lit={lit}
          className={wide ? "h-40 w-full md:h-56 lg:h-full lg:min-h-80" : "h-40 w-full md:h-56"}
          picture={<TabletPicture roomName={room.name} lit={lit} className="h-28 md:h-40" />}
        />
      }
      status={
        <TabletStatus
          state={state}
          since={offlineSinceShort(device.lastSeenAt)}
          breathe={breathe}
        />
      }
      note={callReasonOf(state)}
      actions={
        <>
          <Button
            variant={honey ? "primary" : "secondary"}
            size="xl"
            shine={honey}
            className={`flex-[1.6] px-5! ${PHONE_BUTTON}`}
            aria-label={`「${device.name}」を呼び出す`}
            busy={pending}
            disabled={!canCall || calling.busy}
            onClick={() =>
              void calling.start(device.id, {
                kind: "call",
                target: { type: "device", deviceId: device.id },
              })
            }
          >
            {!pending && <PhoneIcon className="size-8 shrink-0 md:size-10" />}
            {/* 押したら、すぐに言葉が変わる（通話の画面が出るまでの間） */}
            {pending ? "呼んでいます" : "呼ぶ"}
          </Button>
          <Button
            size="xl"
            className={`flex-1 px-5! ${PHONE_BUTTON}`}
            aria-label={`「${device.name}」で音を鳴らす`}
            // 鳴らせるのは、つながっているほかのタブレット。通話の途中でも鳴らせる
            disabled={!canSoundOf(state)}
            onClick={onSound}
          >
            <SpeakerIcon className="size-8 shrink-0 md:size-10" />音
          </Button>
        </>
      }
      alert={failure !== null && <Notice tone="danger">{errorMessage(failure)}</Notice>}
    />
  );
}

/** タブレットのいまの様子の、大きな 1 言。言葉と、灯り・札・輪の形で言う。 */
function TabletStatus({
  state,
  since,
  breathe,
}: {
  state: TabletState;
  /** つながらなくなった時（「18:40 から」）。 */
  since: string | null;
  breathe: boolean;
}) {
  switch (state.kind) {
    case "callable":
      return (
        <StatusWord id="callable">
          <StatusLamp state="lit" breathe={breathe} />
          呼べます
        </StatusWord>
      );
    case "activity":
      return (
        <StatusWord id={state.activity}>
          <StatusChip
            tone="lamp"
            icon={state.activity === "broadcast" ? <MegaphoneIcon /> : <PhoneIcon />}
          >
            {ACTIVITY_WORDS[state.activity]}
          </StatusChip>
        </StatusWord>
      );
    case "self":
      return (
        <StatusWord id="self">
          <StatusChip tone="plate" icon={<PinIcon />}>
            この端末
          </StatusChip>
        </StatusWord>
      );
    case "offline":
      return (
        <StatusWord id="offline" after={since}>
          <StatusLamp state="off" />
          <span className="text-ink-soft">つながらない</span>
        </StatusWord>
      );
    case "unknown":
      return (
        <StatusWord id="unknown">
          <StatusLamp state="dim" />
          <span className="text-ink-soft">分かりません</span>
        </StatusWord>
      );
    case "waiting":
      // サーバーに聞いている間は、何も言わない（行の高さは空けておく）
      return null;
  }
}
