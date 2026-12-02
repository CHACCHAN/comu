import type { Camera, Device, Person, Room, Switch } from "@comu/shared";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import { ACTIVITY_WORDS, type Activity } from "../calls/ongoing";
import { errorMessage } from "../messages";
import { useRoomImage } from "../queries";
import { whereOf } from "../screens/PeopleList";
import type { RoomStatus } from "../screens/room/status";
import {
  callReasonOf,
  canSoundOf,
  offlineSinceShort,
  type TabletState,
} from "../screens/room/tablet-state";
import { useSwitchControl } from "../screens/room/use-switch-control";
import { STATUS_WORDS, SWITCH_WORDS } from "../status-words";
import { Button } from "../ui/Button";
import {
  CameraIcon,
  LightIcon,
  MegaphoneIcon,
  PanTiltIcon,
  PhoneIcon,
  PowerIcon,
  SpeakerIcon,
} from "../ui/icons";
import { LineRow } from "../ui/LineList";
import { Notice } from "../ui/Notice";
import { RoomThumb } from "../ui/RoomPhoto";
import { SmallChip, StatusChip, StatusLamp } from "../ui/Status";

type Calling = ReturnType<typeof useStartCall>;

/**
 * タブレット 1 台の行（クライアントのホームと、部屋の面）。名前・いまの様子・「呼ぶ」。
 * 呼べない時は、ボタンが押せず、様子の言葉が、その訳。様子の言葉と決め方は、キオスクのカードと同じ（`tabletStateOf`）。
 * `onSound` を渡すと、部屋の面の形: 「音」のボタンと、いつからつながらないか・押せない訳も出す。
 * `primary` は、「呼ぶ」が、その面の主役か。
 */
export function TabletRow({
  device,
  state,
  calling,
  primary = false,
  onSound,
}: {
  device: Device;
  state: TabletState;
  calling: Calling;
  primary?: boolean;
  onSound?: () => void;
}) {
  const full = onSound !== undefined;
  const pending = calling.pending === device.id;
  const failure = calling.failure?.where === device.id ? calling.failure.error : null;
  return (
    <LineRow
      stack={full}
      off={state.kind === "offline" || state.kind === "unknown"}
      title={device.name}
      detail={
        <TabletLine state={state} since={full ? offlineSinceShort(device.lastSeenAt) : null} />
      }
      hint={full ? callReasonOf(state) : undefined}
      action={
        <>
          <CallButton
            label={`「${device.name}」を呼び出す`}
            primary={primary}
            pending={pending}
            disabled={state.kind !== "callable" || calling.busy}
            onCall={() =>
              void calling.start(device.id, {
                kind: "call",
                target: { type: "device", deviceId: device.id },
              })
            }
          />
          {full && (
            <Button
              aria-label={`「${device.name}」で音を鳴らす`}
              // 鳴らせるのは、つながっているタブレット。通話の途中でも鳴らせる
              disabled={!canSoundOf(state)}
              onClick={onSound}
            >
              <SpeakerIcon className="size-6 shrink-0" />音
            </Button>
          )}
        </>
      }
      note={failure !== null && <Notice tone="danger">{errorMessage(failure)}</Notice>}
    />
  );
}

/** タブレットの、いまの様子の 1 行（キオスクのカードと、同じ言葉）。`since` は、いつからつながらないか。 */
function TabletLine({ state, since }: { state: TabletState; since: string | null }) {
  switch (state.kind) {
    case "callable":
      return (
        <>
          <StatusLamp state="lit" />
          {STATUS_WORDS.callable}
        </>
      );
    case "activity":
      return (
        <StatusChip
          tone="lamp"
          icon={state.activity === "broadcast" ? <MegaphoneIcon /> : <PhoneIcon />}
        >
          {ACTIVITY_WORDS[state.activity]}
        </StatusChip>
      );
    case "offline":
      return (
        <>
          <StatusLamp state="off" />
          {STATUS_WORDS.offline}
          {since !== null && <span>{since}</span>}
        </>
      );
    case "unknown":
      return (
        <>
          <StatusLamp state="dim" />
          {STATUS_WORDS.unknown}
        </>
      );
    case "self":
    case "waiting":
      // サーバーに聞いている間は、何も言わない
      return null;
  }
}

/**
 * カメラ 1 台の行（クライアントのホームと、部屋の面）。名前・いま映せるか・「映す」。映せない間は、押せない。
 * `full` は、部屋の面の形（首振りできるカメラに、その印を添える。狭い画面では、「映す」を下の段に回す）。
 * `primary` は、「映す」が、その面の主役か（タブレットの無い部屋）。
 */
export function CameraRow({
  camera,
  onOpen,
  primary = false,
  full = false,
}: {
  camera: Camera;
  onOpen: () => void;
  primary?: boolean;
  full?: boolean;
}) {
  return (
    <LineRow
      stack={full}
      off={!camera.available}
      title={camera.name}
      detail={
        <>
          <CameraIcon className="size-5 shrink-0" />
          {camera.available ? STATUS_WORDS.watchable : STATUS_WORDS.unwatchable}
          {full && camera.available && camera.panTilt && (
            <SmallChip icon={<PanTiltIcon />}>首振り</SmallChip>
          )}
        </>
      }
      action={
        <Button
          variant={primary ? "primary" : "secondary"}
          aria-label={`カメラ「${camera.name}」を映す`}
          disabled={!camera.available}
          onClick={onOpen}
        >
          {full && <CameraIcon className="size-6 shrink-0" />}
          映す
        </Button>
      }
    />
  );
}

/**
 * 照明・スイッチ 1 つの行（クライアントの部屋の面）。名前・いまの様子（「点いている」「消えている」「使えない」）と、
 * 切り替えるボタン 1 つ（「点ける」「消す」。スイッチは「入れる」「切る」）。決め方と言葉は、キオスクのカードと同じ（`useSwitchControl`）。
 * ボタンは、いつも白（主役にしない）。押すと、返事が来るまで待つ形になる。押せない時は、訳を言う。
 * 狭い画面では、ボタンを下の段に回す（同じ一覧の、カメラの行と同じ形）。
 */
export function SwitchRow({ item }: { item: Switch }) {
  const control = useSwitchControl(item);
  const { state } = control;
  const Icon = item.kind === "light" ? LightIcon : PowerIcon;
  return (
    <LineRow
      stack
      off={state.kind === "unavailable" || state.kind === "unknown"}
      title={item.name}
      detail={
        <>
          <StatusLamp state={state.kind === "on" ? "lit" : state.kind === "off" ? "off" : "dim"} />
          {control.word}
        </>
      }
      hint={control.reason}
      action={
        <Button
          aria-label={control.label}
          busy={control.pending}
          disabled={!control.enabled}
          onClick={control.toggle}
        >
          {!control.pending && <Icon className="size-6 shrink-0" />}
          {control.verb}
        </Button>
      }
      note={
        control.failure !== null && <Notice tone="danger">{errorMessage(control.failure)}</Notice>
      }
    />
  );
}

/**
 * 1 人の行（クライアントのホームと、「人」の面）。名前・いまの様子・「呼ぶ」。
 * 呼べない時（通話の途中・いなくなった）も、「呼ぶ」は同じ所に置いたまま押せなくし、訳を言う（`full` の時は、言葉でも）。
 * `online` が false なのは、かけて断られた後で、いなくなった人（訳を読めるように、行を残す）。
 */
export function PersonRow({
  person,
  activity,
  calling,
  online = true,
  primary = false,
  full = false,
}: {
  person: Person;
  /** 通話中・呼び出し中なら、していること。 */
  activity: Activity | null;
  calling: Calling;
  online?: boolean;
  primary?: boolean;
  /** 「人」の面の形（押せない訳も、言葉で出す）。 */
  full?: boolean;
}) {
  const where = whereOf(person);
  const failure = calling.failure?.where === where ? calling.failure.error : null;
  return (
    <LineRow
      off={!online}
      // 「さん」だけが、次の行に落ちないように（切れない空き）
      title={`${person.name}\u00a0さん`}
      detail={
        activity !== null ? (
          <StatusChip tone="lamp" icon={<PhoneIcon />}>
            {ACTIVITY_WORDS[activity]}
          </StatusChip>
        ) : online ? (
          <>
            <StatusLamp state="lit" />
            {STATUS_WORDS.callable}
          </>
        ) : (
          <>
            <StatusLamp state="off" />
            {STATUS_WORDS.offline}
          </>
        )
      }
      hint={
        full
          ? activity !== null
            ? "終わると、呼べます"
            : online
              ? undefined
              : "つながると、呼べます"
          : undefined
      }
      action={
        <CallButton
          label={`${person.name} さんを呼び出す`}
          primary={primary}
          pending={calling.pending === where}
          disabled={!online || activity !== null || calling.busy}
          onCall={() =>
            void calling.start(where, {
              kind: "call",
              target: { type: "user", userId: person.id },
            })
          }
        />
      }
      note={
        failure !== null && (
          <Notice tone="danger">
            {isApiError(failure, "nobody_reachable")
              ? `${person.name} さんは、いま出られません。`
              : errorMessage(failure)}
          </Notice>
        )
      }
    />
  );
}

/**
 * 部屋の 1 行（クライアントの「部屋」の一覧）。押すと、その部屋の面が開く。名前は部屋の名前、説明は、いまの様子。
 * 様子の言葉と決め方は、キオスクのレールと同じ（`roomStatusOf`・`STATUS_WORDS`）。
 */
export function RoomRow({
  room,
  status,
  onOpen,
}: {
  room: Room;
  status: RoomStatus;
  onOpen: () => void;
}) {
  const image = useRoomImage(room);
  return (
    <LineRow
      onOpen={onOpen}
      label={room.name}
      title={room.name}
      aside={image && <RoomThumb src={image} />}
      off={status.kind === "offline" || status.kind === "unknown" || status.kind === "empty"}
      detail={<RoomLine status={status} />}
    />
  );
}

/** 部屋の、いまの様子の 1 行。 */
function RoomLine({ status }: { status: RoomStatus }) {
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
          <CameraIcon className="size-5 shrink-0" />
          カメラ
        </>
      );
    case "switch":
      return (
        <>
          {status.light ? (
            <LightIcon className="size-5 shrink-0" />
          ) : (
            <PowerIcon className="size-5 shrink-0" />
          )}
          {SWITCH_WORDS[status.light ? "light" : "switch"].noun}
        </>
      );
    case "self":
      // クライアントは、端末ではないので、「ここ」にはならない（`selfDeviceId` を渡さない）
      return STATUS_WORDS.here;
    case "empty":
      return STATUS_WORDS.empty;
    case "unknown":
      return STATUS_WORDS.unknown;
  }
}

/** 行の右の「呼ぶ」。押したら、すぐに待つ形になる（通話の画面が出るまでの間）。 */
export function CallButton({
  label,
  pending,
  disabled,
  onCall,
  primary = false,
}: {
  label: string;
  pending: boolean;
  disabled: boolean;
  onCall: () => void;
  primary?: boolean;
}) {
  return (
    <Button
      variant={primary ? "primary" : "secondary"}
      aria-label={label}
      busy={pending}
      disabled={disabled}
      onClick={onCall}
    >
      {!pending && <PhoneIcon className="size-6 shrink-0" />}
      呼ぶ
    </Button>
  );
}
