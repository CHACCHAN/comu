import type { Room, Switch } from "@comu/shared";
import { useState } from "react";
import { errorMessage } from "../../messages";
import { useDeleteSwitch, useUpdateSwitch } from "../../queries";
import { SWITCH_WORDS } from "../../status-words";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { useToast } from "../../ui/Toast";
import { HomeAssistantForm } from "./HomeAssistantForm";

/**
 * 部屋に置いた照明・スイッチの、名前と置く部屋を変える・削除する（管理者）。
 * Home Assistant のどの物かは、替えられない（api が受けない）。替える時は、削除して、「端末を追加」で置き直す。
 * 見出しと言葉は、種類（照明・スイッチ）で変わる（「照明の変更」）。
 */
export function SwitchDialog({
  item,
  rooms,
  onClose,
}: {
  item: Switch;
  rooms: Room[];
  onClose: () => void;
}) {
  const toast = useToast();
  const update = useUpdateSwitch();
  const remove = useDeleteSwitch();
  const [confirming, setConfirming] = useState(false);
  const noun = SWITCH_WORDS[item.kind].noun;

  if (confirming) {
    return (
      <Dialog tone="danger" title={`${noun}「${item.name}」を削除しますか？`} onClose={onClose}>
        <DialogLead tone="danger" picture={<Picture kind="bin" className="h-14 w-auto" />}>
          削除すると、部屋を開いても、この{noun}は出なくなります。{noun}そのものと、Home Assistant
          の設定は、変わりません。
        </DialogLead>
        {remove.isError && <Notice tone="danger">{errorMessage(remove.error)}</Notice>}
        <DialogActions>
          <Button
            variant="danger"
            busy={remove.isPending}
            onClick={() =>
              remove.mutate(item.id, {
                onSuccess: () => {
                  toast(`${noun}「${item.name}」を削除しました`);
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
    <Dialog title={`${noun}の変更`} onClose={onClose}>
      <DialogLead picture={<Picture kind={item.kind} className="h-14 w-auto" />}>
        Home Assistant の{noun}
        <span className="block">{item.entityId}</span>
      </DialogLead>
      <HomeAssistantForm
        rooms={rooms}
        mode={{ kind: "switch", item }}
        busy={update.isPending}
        failure={update.error}
        submitLabel="保存する"
        onCancel={onClose}
        onSubmit={(fields) => {
          // 変えたものだけを送る
          const changes = {
            name: fields.name === item.name ? undefined : fields.name,
            roomId: fields.roomId === item.roomId ? undefined : fields.roomId,
          };
          if (changes.name === undefined && changes.roomId === undefined) {
            onClose();
            return;
          }
          update.mutate(
            { id: item.id, ...changes },
            {
              onSuccess: () => {
                toast(`${noun}の変更を保存しました`);
                onClose();
              },
            },
          );
        }}
      />

      <Button variant="danger-quiet" className="self-start" onClick={() => setConfirming(true)}>
        <TrashIcon className="size-5 shrink-0" />
        この{noun}を削除する
      </Button>
    </Dialog>
  );
}
