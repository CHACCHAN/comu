import { type Room, saveRoomRequestSchema } from "@comu/shared";
import { type FormEvent, useState } from "react";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { useDeleteRoom, useSaveRoom } from "../queries";
import { Button } from "../ui/Button";
import { Dialog, DialogActions } from "../ui/Dialog";
import { TextField } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { useToast } from "../ui/Toast";

type Props = {
  /** 変える部屋。無ければ、新しく作る。 */
  room?: Room;
  /** この部屋にある端末の数。端末がある部屋は削除できない。 */
  deviceCount: number;
  onClose: () => void;
};

/** 部屋を追加する・名前を変える・削除する。 */
export function RoomDialog({ room, deviceCount, onClose }: Props) {
  const toast = useToast();
  const save = useSaveRoom();
  const remove = useDeleteRoom();
  const [name, setName] = useState(room?.name ?? "");
  const [nameError, setNameError] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = saveRoomRequestSchema.safeParse({ name });
    if (!parsed.success) {
      setNameError("部屋の名前を、40 文字までで入れてください。");
      return;
    }
    setNameError(undefined);
    if (room && parsed.data.name === room.name) {
      onClose();
      return;
    }
    save.mutate(
      { id: room?.id, name: parsed.data.name },
      {
        onSuccess: (saved) => {
          toast(room ? "部屋の名前を変えました" : `部屋「${saved.name}」を追加しました`);
          onClose();
        },
        onError: (error) => {
          if (isApiError(error, "room_name_taken")) setNameError(errorMessage(error));
        },
      },
    );
  };

  if (room && confirming) {
    return (
      <Dialog title={`部屋「${room.name}」を削除しますか？`} onClose={onClose}>
        <p className="text-ink-soft">削除した部屋は、元に戻せません。</p>
        {remove.isError && <Notice tone="danger">{errorMessage(remove.error)}</Notice>}
        <DialogActions>
          <Button
            variant="danger"
            busy={remove.isPending}
            onClick={() =>
              remove.mutate(room.id, {
                onSuccess: () => {
                  toast(`部屋「${room.name}」を削除しました`);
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
    <Dialog title={room ? "部屋の変更" : "部屋を追加"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <TextField
          label="部屋の名前"
          hint={room ? undefined : "リビング、キッチン、こども部屋 など"}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={nameError}
          maxLength={40}
          autoComplete="off"
          enterKeyHint="done"
          data-autofocus={room ? undefined : true}
        />
        {save.isError && !isApiError(save.error, "room_name_taken") && (
          <Notice tone="danger">{errorMessage(save.error)}</Notice>
        )}
        <DialogActions>
          <Button type="submit" variant="primary" busy={save.isPending}>
            {room ? "保存する" : "追加する"}
          </Button>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>

      {room && (
        <div className="flex flex-col items-start gap-2 border-line border-t pt-4">
          {deviceCount > 0 ? (
            <p className="text-sm text-ink-soft">
              この部屋には端末が {deviceCount}{" "}
              台あるので、削除できません。削除するには、先に端末を別の部屋へ移すか、端末を削除してください。
            </p>
          ) : (
            <Button variant="danger-quiet" className="-ml-5" onClick={() => setConfirming(true)}>
              この部屋を削除する
            </Button>
          )}
        </div>
      )}
    </Dialog>
  );
}
