import {
  DEFAULT_CALL_VOLUME,
  type Device,
  deviceNameSchema,
  isTabletAppOutdated,
  type Room,
  TABLET_APP_MIN_VERSION,
} from "@comu/shared";
import { type FormEvent, useState } from "react";
import { errorMessage } from "../../messages";
import { useDeleteDevice, useUpdateDevice } from "../../queries";
import { ActionButton } from "../../ui/ActionButton";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { SelectField, SwitchField, TextField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { useToast } from "../../ui/Toast";

/** 「暗くするまで」の選択肢（秒）。 */
const DIM_AFTER_CHOICES: Array<[seconds: number, label: string]> = [
  [30, "30 秒"],
  [60, "1 分"],
  [180, "3 分"],
  [300, "5 分"],
  [600, "10 分"],
  [1800, "30 分"],
  [3600, "1 時間"],
];
/** 「暗くしない」を選んだ時の、欄の値。 */
const NEVER = "never";

/** 「暗い時の明るさ」の選択肢（%）。 */
const DIM_BRIGHTNESS_CHOICES: Array<[percent: number, label: string]> = [
  [1, "いちばん暗く"],
  [5, "5%"],
  [10, "10%"],
  [25, "25%"],
  [50, "50%"],
];

/** 「通話の音量」の選択肢（%）。 */
const CALL_VOLUME_CHOICES: Array<[percent: number, label: string]> = [
  [40, "40%"],
  [60, "60%"],
  [80, "80%"],
  [100, "100%（いちばん大きく）"],
];

/** 選択肢に無い値（api から直接入れた値）も、選べるように足す。 */
function withCurrent(
  choices: Array<[number, string]>,
  current: number | null,
  label: (value: number) => string,
): Array<[number, string]> {
  if (current === null || choices.some(([value]) => value === current)) return choices;
  return [...choices, [current, label(current)] as [number, string]].sort((a, b) => a[0] - b[0]);
}

type Props = {
  device: Device;
  rooms: Room[];
  onClose: () => void;
};

/**
 * 端末の名前を変える・別の部屋へ移す・端末の設定（自動で出る・ディスプレイを暗くする・押した時の音・通話の音量）を
 * 決める・削除する。
 */
export function DeviceDialog({ device, rooms, onClose }: Props) {
  const toast = useToast();
  const update = useUpdateDevice();
  const remove = useDeleteDevice();
  const [name, setName] = useState(device.name);
  const [roomId, setRoomId] = useState(device.roomId);
  const [autoAnswer, setAutoAnswer] = useState(device.autoAnswer);
  const [dimAfterSeconds, setDimAfterSeconds] = useState(device.dimAfterSeconds);
  const [dimBrightness, setDimBrightness] = useState(device.dimBrightness);
  // 古い api は、この設定を返さない（その間は、鳴らす）
  const [tapSound, setTapSound] = useState(device.tapSound ?? true);
  const initialCallVolume = device.callVolume ?? DEFAULT_CALL_VOLUME;
  const [callVolume, setCallVolume] = useState(initialCallVolume);
  const [nameError, setNameError] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = deviceNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError("端末の名前を、40 文字までで入れてください。");
      return;
    }
    setNameError(undefined);
    // 変えたものだけを送る
    const changes = {
      name: parsed.data === device.name ? undefined : parsed.data,
      roomId: roomId === device.roomId ? undefined : roomId,
      autoAnswer: autoAnswer === device.autoAnswer ? undefined : autoAnswer,
      dimAfterSeconds: dimAfterSeconds === device.dimAfterSeconds ? undefined : dimAfterSeconds,
      dimBrightness: dimBrightness === device.dimBrightness ? undefined : dimBrightness,
      tapSound: tapSound === (device.tapSound ?? true) ? undefined : tapSound,
      callVolume: callVolume === initialCallVolume ? undefined : callVolume,
    };
    if (Object.values(changes).every((value) => value === undefined)) {
      onClose();
      return;
    }
    update.mutate(
      { id: device.id, ...changes },
      {
        onSuccess: () => {
          toast("端末の変更を保存しました");
          onClose();
        },
      },
    );
  };

  if (confirming) {
    return (
      <Dialog tone="danger" title={`端末「${device.name}」を削除しますか？`} onClose={onClose}>
        <DialogLead tone="danger" picture={<Picture kind="bin" className="h-14 w-auto" />}>
          削除すると、このタブレットでは comu
          を使えなくなります。もう一度使う時は、タブレットで登録をやり直します。
        </DialogLead>
        {remove.isError && <Notice tone="danger">{errorMessage(remove.error)}</Notice>}
        <DialogActions>
          <Button
            variant="danger"
            busy={remove.isPending}
            onClick={() =>
              remove.mutate(device.id, {
                onSuccess: () => {
                  toast(`端末「${device.name}」を削除しました`);
                  onClose();
                },
              })
            }
          >
            削除する
          </Button>
          <Button onClick={() => setConfirming(false)}>やめる</Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog title="端末の変更" onClose={onClose}>
      {isTabletAppOutdated(device.appVersion) && (
        <Notice>
          この端末のアプリ（版 {device.appVersion}）は古くなっています。版 {TABLET_APP_MIN_VERSION}{" "}
          か、それより新しいアプリを入れてください。
        </Notice>
      )}
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <TextField
          label="端末の名前"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={nameError}
          maxLength={40}
          autoComplete="off"
          enterKeyHint="done"
        />
        <SelectField
          label="置いてある部屋"
          value={roomId}
          onChange={(event) => setRoomId(event.target.value)}
        >
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </SelectField>
        {/* 入れると、カメラとマイクがひとりでに入る。気づいてほしい設定なので、入っている間は灯りの色にする */}
        <FieldGroup legend="呼び出し" tone={autoAnswer ? "lamp" : "well"}>
          <SwitchField
            label="呼び出しに、自動で出る"
            hint="呼び出し音を鳴らさずに、すぐ通話が始まります。この端末のカメラとマイクが、ひとりでに入ります。"
            checked={autoAnswer}
            onChange={setAutoAnswer}
          />
        </FieldGroup>
        <FieldGroup legend="ディスプレイ">
          {/* 名前が長いので、行の長さをそろえて折る（「する」だけが次の行に落ちない） */}
          <div className="text-balance">
            <SelectField
              label="使っていない時に、ディスプレイを暗くする"
              hint="誰も触らないまま、この時間が過ぎると、暗くなります。触るか、呼び出しが来ると、戻ります。アプリを入れたタブレットで効きます。"
              value={dimAfterSeconds === null ? NEVER : String(dimAfterSeconds)}
              onChange={(event) =>
                setDimAfterSeconds(event.target.value === NEVER ? null : Number(event.target.value))
              }
            >
              <option value={NEVER}>暗くしない</option>
              {withCurrent(DIM_AFTER_CHOICES, dimAfterSeconds, (seconds) => `${seconds} 秒`).map(
                ([seconds, label]) => (
                  <option key={seconds} value={seconds}>
                    {label}
                  </option>
                ),
              )}
            </SelectField>
          </div>
          {dimAfterSeconds !== null && (
            <SelectField
              label="暗い時の明るさ"
              value={String(dimBrightness)}
              onChange={(event) => setDimBrightness(Number(event.target.value))}
            >
              {withCurrent(DIM_BRIGHTNESS_CHOICES, dimBrightness, (percent) => `${percent}%`).map(
                ([percent, label]) => (
                  <option key={percent} value={percent}>
                    {label}
                  </option>
                ),
              )}
            </SelectField>
          )}
        </FieldGroup>
        <FieldGroup legend="音">
          <SwitchField
            label="押した時に、音を鳴らす"
            hint="ボタンやタブを押した時に、小さな音が鳴ります。通話の間は、鳴りません。"
            checked={tapSound}
            onChange={setTapSound}
          />
          <SelectField
            label="通話の音量"
            hint="通話でつながると、相手の声が、この音量になります（声はスピーカーから出ます）。通話の途中に音量のボタンで変えても、次の通話は、この音量から始まります。アプリを入れたタブレットで効きます。"
            value={String(callVolume)}
            onChange={(event) => setCallVolume(Number(event.target.value))}
          >
            {withCurrent(CALL_VOLUME_CHOICES, callVolume, (percent) => `${percent}%`).map(
              ([percent, label]) => (
                <option key={percent} value={percent}>
                  {label}
                </option>
              ),
            )}
          </SelectField>
        </FieldGroup>
        {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
        <DialogActions>
          <ActionButton type="submit" busy={update.isPending} failed={update.isError}>
            保存する
          </ActionButton>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>

      <Button variant="danger-quiet" className="self-start" onClick={() => setConfirming(true)}>
        <TrashIcon />
        この端末を削除する
      </Button>
    </Dialog>
  );
}
