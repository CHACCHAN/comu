import {
  type Camera,
  type CameraSource,
  cameraNameSchema,
  type HomeAssistantDevice,
  type HomeAssistantStatus,
  type Room,
  type Switch,
  type SwitchKind,
  type SwitchSource,
  switchNameSchema,
} from "@comu/shared";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { errorMessage } from "../../messages";
import { useCameraSources, useSwitchSources } from "../../queries";
import { SWITCH_WORDS } from "../../status-words";
import { ActionButton } from "../../ui/ActionButton";
import { Button } from "../../ui/Button";
import { ChoiceList, ChoiceRow } from "../../ui/ChoiceRow";
import { DialogActions } from "../../ui/Dialog";
import { SelectField, TextField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { Notice } from "../../ui/Notice";
import { Spinner } from "../../ui/Spinner";

/** 部屋に置ける、Home Assistant（HA）の物の種類。 */
export type PlaceKind = "camera" | SwitchKind;

/** 入れた事（確かめた後）。`name` は、前後の空白を落としてある。 */
export type HomeAssistantFields = {
  kind: PlaceKind;
  name: string;
  roomId: string;
  entityId: string;
};

/**
 * 欄の使い方。
 *   add    … HA にある物を選んで、部屋に置く（「端末を追加」→「Home Assistant の機器」）。カメラ・照明・スイッチの全部から選ぶ
 *   camera … 置いたカメラを変える（「カメラの変更」）。選べるのはカメラだけ（いまのカメラは選べる）
 *   switch … 置いた照明・スイッチを変える（「照明の変更」）。置く物そのものは替えられないので、一覧は出さない
 */
export type HomeAssistantFormMode =
  | { kind: "add" }
  | { kind: "camera"; camera: Camera }
  | { kind: "switch"; item: Switch };

type Errors = Partial<Record<"name" | "roomId" | "entityId", string>>;

/** 物の呼び方（欄の名前・確かめの言葉）。 */
const NOUN: Record<PlaceKind, string> = {
  camera: "カメラ",
  light: SWITCH_WORDS.light.noun,
  switch: SWITCH_WORDS.switch.noun,
};

/** 「置く部屋」に添える 1 言（部屋を開いた所で、何ができるか）。 */
const ROOM_HINT: Record<PlaceKind, string> = {
  camera: "カメラの映像は、この部屋を開いた所に出ます。",
  light: "この部屋を開いた所で、点ける・消すことができます。",
  switch: "この部屋を開いた所で、入れる・切ることができます。",
};

/** HA とつながっていない時に、管理者へ出す言葉。 */
const STATUS_TEXT: Record<Exclude<HomeAssistantStatus, "connected">, string> = {
  unconfigured:
    "comu は、まだ Home Assistant につながっていません。comu の設定に、Home Assistant の URL とトークンを入れると、機器を選べます。",
  connecting: "Home Assistant につないでいます…",
  auth_failed:
    "Home Assistant が、comu のトークンを断りました。Home Assistant で作ったトークンを、comu の設定に入れ直してください。",
  unreachable: "Home Assistant に届きません。Home Assistant が動いているかを確かめてください。",
};

/**
 * Home Assistant の物（カメラ・照明・スイッチ）を部屋に置く・変える時の欄。HA の機器・置く部屋・名前。
 * 物そのもの（カメラの IP アドレスとアカウント・照明のつなぎ方）は、HA の画面で足す。
 * HA の機器は、初めから一覧で出す。置けない物（カメラも照明もスイッチも無い機器・ほかの部屋に置いた物）も、
 * グレーにして、訳を添えて出す（利用者が決めた）。欄の名前と確かめの言葉は、選んだ物の種類に合わせる（「照明の名前」）。
 */
export function HomeAssistantForm({
  rooms,
  mode,
  busy,
  failure,
  submitLabel,
  onSubmit,
  onCancel,
  cancelLabel = "やめる",
}: {
  rooms: Room[];
  mode: HomeAssistantFormMode;
  busy: boolean;
  failure: unknown;
  submitLabel: string;
  onSubmit: (fields: HomeAssistantFields) => void;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const current = mode.kind === "camera" ? mode.camera : mode.kind === "switch" ? mode.item : null;
  const cameraSources = useCameraSources(mode.kind !== "switch");
  const switchSources = useSwitchSources(mode.kind === "add");
  const [name, setName] = useState(current?.name ?? "");
  // 部屋が 1 つだけなら、選ぶまでもない
  const [roomId, setRoomId] = useState(
    current?.roomId ?? (rooms.length === 1 ? (rooms[0]?.id ?? "") : ""),
  );
  const [entityId, setEntityId] = useState(current?.entityId ?? "");
  const [errors, setErrors] = useState<Errors>({});

  const picking = mode.kind !== "switch";
  const queries = mode.kind === "add" ? [cameraSources, switchSources] : [cameraSources];
  const pending = queries.some((query) => query.isPending);
  const failed = queries.find((query) => query.isError)?.error;
  const status = cameraSources.data?.status ?? switchSources.data?.status;
  const rows = pickerRows({
    mode,
    cameras: cameraSources.data?.sources ?? [],
    switches: mode.kind === "add" ? (switchSources.data?.sources ?? []) : [],
    others: cameraSources.data?.otherDevices ?? [],
    connected: status === "connected",
  });
  const chosen = rows.find((row) => row.entityId !== null && row.entityId === entityId);
  const kind: PlaceKind | null =
    mode.kind === "camera"
      ? "camera"
      : mode.kind === "switch"
        ? mode.item.kind
        : (chosen?.kind ?? null);
  const noun = kind === null ? null : NOUN[kind];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (roomId === "") {
      found.roomId = noun ? `${noun}を置く部屋を選んでください。` : "置く部屋を選んでください。";
    }
    if (entityId === "" || kind === null) {
      found.entityId =
        mode.kind === "camera"
          ? "置くカメラを、一覧から選んでください。"
          : "置く物を、一覧から選んでください。";
    }
    const nameSchema = kind === "camera" ? cameraNameSchema : switchNameSchema;
    if (!nameSchema.safeParse(name).success) {
      found.name = noun
        ? `${noun}の名前を、40 文字までで入れてください。`
        : "名前を、40 文字までで入れてください。";
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || kind === null) return;
    onSubmit({ kind, name: name.trim(), roomId, entityId });
  };

  const roomName = rooms.find((room) => room.id === roomId)?.name;
  // 名前の候補: HA での名前か、部屋の名前から
  const suggestions = [
    ...new Set(
      [chosen?.name, roomName && noun && `${roomName}の${noun}`]
        .filter((text): text is string => typeof text === "string" && text.trim() !== "")
        .map((text) => text.trim().slice(0, 40)),
    ),
  ];
  const clear = (field: keyof Errors) =>
    setErrors((current) => ({ ...current, [field]: undefined }));

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {picking && (
        <div className="flex flex-col gap-2">
          {pending ? (
            <p role="status" className="flex items-center gap-2 text-ink-soft">
              <Spinner />
              Home Assistant の機器を読んでいます…
            </p>
          ) : failed !== undefined ? (
            <Notice tone="danger">{errorMessage(failed)}</Notice>
          ) : (
            <DevicePicker
              rows={rows}
              hint={
                mode.kind === "add"
                  ? "いま部屋に置けるのは、カメラ・照明・スイッチです。"
                  : "ここで選べるのは、カメラだけです。"
              }
              value={entityId}
              onChange={(next) => {
                setEntityId(next);
                clear("entityId");
              }}
              error={errors.entityId}
            />
          )}
          {status !== undefined && status !== "connected" && <Notice>{STATUS_TEXT[status]}</Notice>}
          {status === "connected" && !pending && !rows.some((row) => row.entityId !== null) && (
            <Notice>
              {mode.kind === "add"
                ? "Home Assistant に、部屋に置ける物（カメラ・照明・スイッチ）が、まだありません。Home Assistant の画面で、足してください。"
                : "Home Assistant に、カメラがまだありません。Home Assistant の画面で、カメラを足してください。"}
            </Notice>
          )}
        </div>
      )}

      <SelectField
        label="置く部屋"
        hint={kind === null ? undefined : ROOM_HINT[kind]}
        value={roomId}
        onChange={(event) => setRoomId(event.target.value)}
        error={errors.roomId}
      >
        <option value="" disabled>
          選んでください
        </option>
        {rooms.map((room) => (
          <option key={room.id} value={room.id}>
            {room.name}
          </option>
        ))}
      </SelectField>

      <div className="flex flex-col gap-2">
        <TextField
          label={noun === null ? "名前" : `${noun}の名前`}
          hint={noun === null ? undefined : `${roomName ?? "リビング"}の${noun} など`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          maxLength={40}
          autoComplete="off"
        />
        {name.trim() === "" && suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <SuggestButton
                key={suggestion}
                onClick={() => {
                  setName(suggestion);
                  clear("name");
                }}
              >
                「{suggestion}」にする
              </SuggestButton>
            ))}
          </div>
        )}
      </div>

      {failure !== null && failure !== undefined && (
        <Notice tone="danger">{errorMessage(failure)}</Notice>
      )}
      <DialogActions>
        <ActionButton type="submit" busy={busy} failed={failure !== null && failure !== undefined}>
          {submitLabel}
        </ActionButton>
        <Button onClick={onCancel}>{cancelLabel}</Button>
      </DialogActions>
    </form>
  );
}

type PickerRow = {
  key: string;
  /** 選んだ時の値（エンティティ）。置けない機器は null */
  entityId: string | null;
  /** 選んだ時の種類（置けない機器は null） */
  kind: PlaceKind | null;
  name: string;
  /** 名前の下の一言（エンティティか、メーカーと型番） */
  detail: string | null;
  /** 選べない訳（選べる時は null） */
  blocked: string | null;
  /** 選べるが、添えておく一言 */
  note: string | null;
};

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ja");

/**
 * 一覧の行。カメラ → 照明とスイッチ → 置けない機器の順に、それぞれ名前の順で並べる。
 * 選べない物（ほかの部屋に置いた物・HA につながっていない間の全部・置ける物の無い機器）は、訳を添える。
 */
function pickerRows({
  mode,
  cameras,
  switches,
  others,
  connected,
}: {
  mode: HomeAssistantFormMode;
  cameras: CameraSource[];
  switches: SwitchSource[];
  others: HomeAssistantDevice[];
  connected: boolean;
}): PickerRow[] {
  const editing = mode.kind === "camera" ? mode.camera : undefined;
  const placeable = (taken: boolean, available: boolean) => ({
    blocked: !connected
      ? "Home Assistant につながっていません"
      : taken
        ? "ほかの部屋に置いてあります"
        : null,
    note: available ? null : "いまは使えません",
  });
  const rows: PickerRow[] = [
    ...cameras.toSorted(byName).map((source) => ({
      key: source.entityId,
      entityId: source.entityId,
      kind: "camera" as const,
      name: source.name,
      detail: source.entityId,
      ...placeable(source.cameraId !== null && source.cameraId !== editing?.id, source.available),
    })),
    ...switches.toSorted(byName).map((source) => ({
      key: source.entityId,
      entityId: source.entityId,
      kind: source.kind,
      name: source.name,
      detail: source.entityId,
      ...placeable(source.switchId !== null, source.available),
    })),
    ...others.toSorted(byName).map((device) => ({
      key: `device:${device.id}`,
      entityId: null,
      kind: null,
      name: device.name,
      detail: device.detail,
      blocked: "カメラ・照明・スイッチが無いので、置けません",
      note: null,
    })),
  ];
  // いまのカメラが HA から消えていても、何が選んであるかは出す
  if (editing !== undefined && !cameras.some((source) => source.entityId === editing.entityId)) {
    rows.unshift({
      key: editing.entityId,
      entityId: editing.entityId,
      kind: "camera",
      name: editing.entityId,
      detail: null,
      blocked: null,
      note: "Home Assistant にありません",
    });
  }
  return rows;
}

/** HA の機器の一覧（ラジオ。`ChoiceRow`）。選べない物は、グレーにして、訳を添える。 */
function DevicePicker({
  rows,
  hint,
  value,
  onChange,
  error,
}: {
  rows: PickerRow[];
  hint: string;
  value: string;
  onChange: (entityId: string) => void;
  error?: string;
}) {
  const id = useId();
  return (
    <FieldGroup tone="plain" legend="Home Assistant の機器" showLegend hint={hint} error={error}>
      {rows.length > 0 && (
        <ChoiceList as="ul">
          {rows.map((row) => (
            <ChoiceRow
              key={row.key}
              group={id}
              label={row.name}
              checked={row.entityId !== null && row.entityId === value}
              disabled={row.blocked !== null || row.entityId === null}
              onChoose={() => row.entityId !== null && onChange(row.entityId)}
              detail={
                <>
                  {row.detail}
                  {(row.blocked ?? row.note) && (
                    <span className="block">{row.blocked ?? row.note}</span>
                  )}
                </>
              }
            />
          ))}
        </ChoiceList>
      )}
    </FieldGroup>
  );
}

/** 立ったまま字を打たなくて済むように、作った名前を、押すだけで入れる札。 */
export function SuggestButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="quiet" className="self-start px-4!" onClick={onClick}>
      {children}
    </Button>
  );
}
