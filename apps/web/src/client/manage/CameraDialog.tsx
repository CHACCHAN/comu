import type { Camera, Room } from "@comu/shared";
import { useState } from "react";
import { errorMessage } from "../../messages";
import { useDeleteCamera, useUpdateCamera } from "../../queries";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { useToast } from "../../ui/Toast";
import { HomeAssistantForm } from "./HomeAssistantForm";

/**
 * カメラの名前・置く部屋・Home Assistant のどのカメラかを変える・削除する（管理者）。
 * HA のカメラを替えた時は、api が、保存する前に、HA にそのカメラがあるかを確かめる。
 */
export function CameraDialog({
  camera,
  rooms,
  onClose,
}: {
  camera: Camera;
  rooms: Room[];
  onClose: () => void;
}) {
  const toast = useToast();
  const update = useUpdateCamera();
  const remove = useDeleteCamera();
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <Dialog tone="danger" title={`カメラ「${camera.name}」を削除しますか？`} onClose={onClose}>
        <DialogLead tone="danger" picture={<Picture kind="bin" className="h-14 w-auto" />}>
          削除すると、部屋を開いても、このカメラの映像は出なくなります。カメラそのものの設定は、変わりません。
        </DialogLead>
        {remove.isError && <Notice tone="danger">{errorMessage(remove.error)}</Notice>}
        <DialogActions>
          <Button
            variant="danger"
            busy={remove.isPending}
            onClick={() =>
              remove.mutate(camera.id, {
                onSuccess: () => {
                  toast(`カメラ「${camera.name}」を削除しました`);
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
    <Dialog title="カメラの変更" onClose={onClose}>
      <DialogLead picture={<Picture kind="camera" className="h-14 w-auto" />}>
        Home Assistant のカメラ
        <span className="block">{camera.entityId}</span>
      </DialogLead>
      <HomeAssistantForm
        rooms={rooms}
        mode={{ kind: "camera", camera }}
        busy={update.isPending}
        failure={update.error}
        submitLabel="保存する"
        onCancel={onClose}
        onSubmit={(fields) => {
          // 変えたものだけを送る
          const changes = {
            name: fields.name === camera.name ? undefined : fields.name,
            roomId: fields.roomId === camera.roomId ? undefined : fields.roomId,
            entityId: fields.entityId === camera.entityId ? undefined : fields.entityId,
          };
          if (Object.values(changes).every((value) => value === undefined)) {
            onClose();
            return;
          }
          update.mutate(
            { id: camera.id, ...changes },
            {
              onSuccess: () => {
                toast("カメラの変更を保存しました");
                onClose();
              },
            },
          );
        }}
      />

      <Button variant="danger-quiet" className="self-start" onClick={() => setConfirming(true)}>
        <TrashIcon className="size-5 shrink-0" />
        このカメラを削除する
      </Button>
    </Dialog>
  );
}
