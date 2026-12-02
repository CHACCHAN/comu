import {
  type Camera,
  type CameraSource,
  cameraNameSchema,
  type HomeAssistantDevice,
  type HomeAssistantStatus,
  type Room,
} from "@comu/shared";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { errorMessage } from "../../messages";
import { useCameraSources } from "../../queries";
import { Button } from "../../ui/Button";
import { ChoiceList, ChoiceRow } from "../../ui/ChoiceRow";
import { DialogActions } from "../../ui/Dialog";
import { SelectField, TextField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { Notice } from "../../ui/Notice";
import { Spinner } from "../../ui/Spinner";

/** 入れた事（確かめた後）。 */
export type CameraFields = { name: string; roomId: string; entityId: string };

type Errors = Partial<Record<keyof CameraFields, string>>;

/** HA とつながっていない時に、管理者へ出す言葉。 */
const STATUS_TEXT: Record<Exclude<HomeAssistantStatus, "connected">, string> = {
  unconfigured:
    "comu は、まだ Home Assistant につながっていません。comu の設定に、Home Assistant の URL とトークンを入れると、カメラを選べます。",
  connecting: "Home Assistant につないでいます…",
  auth_failed:
    "Home Assistant が、comu のトークンを断りました。Home Assistant で作ったトークンを、comu の設定に入れ直してください。",
  unreachable: "Home Assistant に届きません。Home Assistant が動いているかを確かめてください。",
};

/**
 * カメラを部屋に置く・変える時の欄。Home Assistant（HA）の機器・置く部屋・名前。
 * カメラそのもの（IP アドレスとカメラのアカウント）は、HA の画面で足す（ONVIF の連携など）。
 * HA の機器は、初めから一覧で出す。いま置けるのはカメラだけで、置けない物（カメラの無い機器・ほかの部屋に置いたカメラ）も、
 * グレーにして、訳を添えて出す（利用者が決めた）。`camera` を渡すと、変える形。
 */
export function CameraForm({
  rooms,
  camera,
  busy,
  failure,
  submitLabel,
  onSubmit,
  onCancel,
  cancelLabel = "やめる",
}: {
  rooms: Room[];
  camera?: Camera;
  busy: boolean;
  failure: unknown;
  submitLabel: string;
  onSubmit: (fields: CameraFields) => void;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const sources = useCameraSources();
  const [name, setName] = useState(camera?.name ?? "");
  // 部屋が 1 つだけなら、選ぶまでもない
  const [roomId, setRoomId] = useState(
    camera?.roomId ?? (rooms.length === 1 ? (rooms[0]?.id ?? "") : ""),
  );
  const [entityId, setEntityId] = useState(camera?.entityId ?? "");
  const [errors, setErrors] = useState<Errors>({});

  const status = sources.data?.status;
  const list = sources.data?.sources ?? [];
  const chosen = list.find((source) => source.entityId === entityId);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (roomId === "") found.roomId = "カメラを置く部屋を選んでください。";
    if (entityId === "") found.entityId = "置くカメラを、一覧から選んでください。";
    if (!cameraNameSchema.safeParse(name).success) {
      found.name = "カメラの名前を、40 文字までで入れてください。";
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSubmit({ name: name.trim(), roomId, entityId });
  };

  const roomName = rooms.find((room) => room.id === roomId)?.name;
  // 名前の候補: HA での名前か、部屋の名前から
  const suggestions = [
    ...new Set(
      [chosen?.name, roomName && `${roomName}のカメラ`]
        .filter((text): text is string => typeof text === "string" && text.trim() !== "")
        .map((text) => text.trim().slice(0, 40)),
    ),
  ];
  const clear = (field: keyof CameraFields) =>
    setErrors((current) => ({ ...current, [field]: undefined }));

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {sources.isPending ? (
          <p role="status" className="flex items-center gap-2 text-ink-soft">
            <Spinner />
            Home Assistant の機器を読んでいます…
          </p>
        ) : sources.isError ? (
          <Notice tone="danger">{errorMessage(sources.error)}</Notice>
        ) : (
          <DevicePicker
            cameras={list}
            others={sources.data?.otherDevices ?? []}
            connected={status === "connected"}
            current={camera}
            value={entityId}
            onChange={(next) => {
              setEntityId(next);
              clear("entityId");
            }}
            error={errors.entityId}
          />
        )}
        {status !== undefined && status !== "connected" && <Notice>{STATUS_TEXT[status]}</Notice>}
        {status === "connected" && list.length === 0 && (
          <Notice>
            Home Assistant に、カメラがまだありません。Home Assistant
            の画面で、カメラを足してください。
          </Notice>
        )}
      </div>

      <SelectField
        label="置く部屋"
        hint="カメラの映像は、この部屋を開いた所に出ます。"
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
          label="カメラの名前"
          hint={`${roomName ?? "リビング"}のカメラ など`}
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
        <Button type="submit" variant="primary" busy={busy}>
          {submitLabel}
        </Button>
        <Button onClick={onCancel}>{cancelLabel}</Button>
      </DialogActions>
    </form>
  );
}

type PickerRow = {
  key: string;
  /** 選んだ時の値（カメラのエンティティ）。置けない機器は null */
  entityId: string | null;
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
 * HA の機器の一覧（ラジオ。`ChoiceRow`）。カメラを先に、ほかの機器を後に、名前の順で並べる。
 * 選べない物（カメラの無い機器・ほかの部屋に置いたカメラ・HA につながっていない間の全部）は、グレーにして、訳を添える。
 */
function DevicePicker({
  cameras,
  others,
  connected,
  current,
  value,
  onChange,
  error,
}: {
  cameras: CameraSource[];
  others: HomeAssistantDevice[];
  connected: boolean;
  /** 変えているカメラ（その物は、選べる） */
  current?: Camera;
  value: string;
  onChange: (entityId: string) => void;
  error?: string;
}) {
  const id = useId();
  const rows: PickerRow[] = [
    ...cameras.toSorted(byName).map((source) => {
      const taken = source.cameraId !== null && source.cameraId !== current?.id;
      return {
        key: source.entityId,
        entityId: source.entityId,
        name: source.name,
        detail: source.entityId,
        blocked: !connected
          ? "Home Assistant につながっていません"
          : taken
            ? "ほかの部屋に置いてあります"
            : null,
        note: source.available ? null : "いまは使えません",
      };
    }),
    ...others.toSorted(byName).map((device) => ({
      key: `device:${device.id}`,
      entityId: null,
      name: device.name,
      detail: device.detail,
      blocked: "カメラではないので、いまは置けません",
      note: null,
    })),
  ];
  // いまの物が HA から消えていても、何が選んであるかは出す
  if (current !== undefined && !cameras.some((source) => source.entityId === current.entityId)) {
    rows.unshift({
      key: current.entityId,
      entityId: current.entityId,
      name: current.entityId,
      detail: null,
      blocked: null,
      note: "Home Assistant にありません",
    });
  }

  return (
    <FieldGroup
      tone="plain"
      legend="Home Assistant の機器"
      showLegend
      hint="いま部屋に置けるのは、カメラだけです。"
      error={error}
    >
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
