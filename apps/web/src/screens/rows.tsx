// 細い線で区切った一覧の行（`LineRow`）のうち、両方の側が使う物: タブレット・カメラ・照明とスイッチ・人。
// 部屋の面（`room/RoomFace.tsx`）・人の面（`PeopleFace.tsx`）と、クライアントのホームが並べる。
// 部屋の行（クライアントの「部屋」の一覧だけ）は `client/rows.tsx`。

import type { Camera, Device, Person, Switch } from "@comu/shared";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import { ACTIVITY_WORDS, type Activity } from "../calls/ongoing";
import { errorMessage } from "../messages";
import { STATUS_WORDS } from "../status-words";
import { Button } from "../ui/Button";
import {
  CameraIcon,
  LightIcon,
  MegaphoneIcon,
  PanTiltIcon,
  PhoneIcon,
  PinIcon,
  PowerIcon,
  SpeakerIcon,
} from "../ui/icons";
import { LineRow } from "../ui/LineList";
import { Notice } from "../ui/Notice";
import { SmallChip, StatusChip, StatusLamp } from "../ui/Status";
import { whereOf } from "./PeopleList";
import { callReasonOf, canSoundOf, offlineSinceShort, type TabletState } from "./room/tablet-state";
import { useSwitchControl } from "./room/use-switch-control";

type Calling = ReturnType<typeof useStartCall>;

/**
 * タブレット 1 台の行（部屋の面と、クライアントのホーム）。名前・いまの様子・「呼ぶ」。
 * 呼べない時は、ボタンが押せず、様子の言葉が、その訳。様子の言葉と決め方は `tabletStateOf`。
 * この画面を出しているタブレット自身（キオスク）は、「この端末」の札で、「呼ぶ」も「音」も押せない（訳は「自分は呼べません」）。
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
              // 鳴らせるのは、つながっているほかのタブレット。通話の途中でも鳴らせる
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

/** タブレットの、いまの様子の 1 行。`since` は、いつからつながらないか。 */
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
      return (
        <StatusChip tone="plate" icon={<PinIcon />}>
          {STATUS_WORDS.thisDevice}
        </StatusChip>
      );
    case "waiting":
      // サーバーに聞いている間は、何も言わない
      return null;
  }
}

/**
 * カメラ 1 台の行（部屋の面と、クライアントのホーム）。名前・いま映せるか・「映す」。映せない間は、押せない。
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
 * 照明・スイッチ 1 つの行（部屋の面）。名前・いまの様子（「点いている」「消えている」「使えない」）と、
 * 切り替えるボタン 1 つ（「点ける」「消す」。スイッチは「入れる」「切る」）。決め方と言葉は `useSwitchControl`。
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
 * 1 人の行（「人」の面と、クライアントのホーム）。名前・いまの様子・「呼ぶ」。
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

/** 行の右の「呼ぶ」。押したら、すぐに待つ形になる（通話の画面が出るまでの間）。 */
function CallButton({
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
