import { type Device, deviceNameSchema, type Room } from "@comu/shared";
import { type FormEvent, useState } from "react";
import { errorMessage } from "../messages";
import { useDeleteDevice, useUpdateDevice } from "../queries";
import { Button } from "../ui/Button";
import { Dialog, DialogActions } from "../ui/Dialog";
import { SelectField, TextField } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { useToast } from "../ui/Toast";

type Props = {
  device: Device;
  rooms: Room[];
  onClose: () => void;
};

/** 端末の名前を変える・別の部屋へ移す・削除する。 */
export function DeviceDialog({ device, rooms, onClose }: Props) {
  const toast = useToast();
  const update = useUpdateDevice();
  const remove = useDeleteDevice();
  const [name, setName] = useState(device.name);
  const [roomId, setRoomId] = useState(device.roomId);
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
    };
    if (changes.name === undefined && changes.roomId === undefined) {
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
      <Dialog title={`端末「${device.name}」を削除しますか？`} onClose={onClose}>
        <p className="text-ink-soft">
          削除すると、このタブレットでは comu
          を使えなくなります。もう一度使う時は、タブレットで登録をやり直します。
        </p>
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
        {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
        <DialogActions>
          <Button type="submit" variant="primary" busy={update.isPending}>
            保存する
          </Button>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>

      <div className="flex flex-col items-start border-line border-t pt-4">
        <Button variant="danger-quiet" className="-ml-5" onClick={() => setConfirming(true)}>
          この端末を削除する
        </Button>
      </div>
    </Dialog>
  );
}
