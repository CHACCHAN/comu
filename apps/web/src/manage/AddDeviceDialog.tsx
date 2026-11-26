import { approvePairingRequestSchema, type Room } from "@comu/shared";
import { type FormEvent, useState } from "react";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { useApprovePairing } from "../queries";
import { Button } from "../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { CodeField, SelectField, TextField } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { useToast } from "../ui/Toast";

type Errors = { code?: string; name?: string; roomId?: string };

/** 入れた字から、番号の数字だけを 6 桁まで残す。全角の数字や、間の空白も受ける。 */
function digitsOf(input: string): string {
  return input.normalize("NFKC").replace(/\D/g, "").slice(0, 6);
}

/** タブレットに出ている番号を入れて、端末を登録する（管理者）。 */
export function AddDeviceDialog({ rooms, onClose }: { rooms: Room[]; onClose: () => void }) {
  const toast = useToast();
  const approve = useApprovePairing();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  // 部屋が 1 つだけなら、選ぶまでもない
  const [roomId, setRoomId] = useState(rooms.length === 1 ? (rooms[0]?.id ?? "") : "");
  const [errors, setErrors] = useState<Errors>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = approvePairingRequestSchema.safeParse({ code, name, roomId });
    if (!parsed.success) {
      const invalid = new Set(parsed.error.issues.map((issue) => issue.path[0]));
      setErrors({
        code: invalid.has("code") ? "タブレットに出ている 6 桁の数字を入れてください。" : undefined,
        name: invalid.has("name") ? "端末の名前を、40 文字までで入れてください。" : undefined,
        roomId: invalid.has("roomId") ? "端末を置く部屋を選んでください。" : undefined,
      });
      return;
    }
    setErrors({});
    approve.mutate(parsed.data, {
      onSuccess: (device) => {
        toast(`端末「${device.name}」を登録しました`);
        onClose();
      },
      onError: (error) => {
        if (
          isApiError(error, "pairing_not_found") ||
          isApiError(error, "pairing_already_approved")
        ) {
          setErrors({ code: errorMessage(error) });
        }
      },
    });
  };

  const roomName = rooms.find((room) => room.id === roomId)?.name;
  const suggestedName = roomName && `${roomName}のタブレット`.slice(0, 40);

  // 番号の誤りは、番号の欄の下に出す。それ以外は、まとめて出す
  const otherError =
    approve.isError &&
    !isApiError(approve.error, "pairing_not_found") &&
    !isApiError(approve.error, "pairing_already_approved");

  return (
    <Dialog title="端末を追加" onClose={onClose}>
      <DialogLead picture={<Picture kind="tablet-code" className="h-14 w-auto" />}>
        登録するタブレットで comu を開き、登録を始めると、画面に 6 桁の番号が出ます。
      </DialogLead>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <CodeField
          label="タブレットに出ている番号"
          value={code}
          onChange={(event) => setCode(digitsOf(event.target.value))}
          error={errors.code}
          autoComplete="off"
          enterKeyHint="next"
          data-autofocus
        />
        <SelectField
          label="置く部屋"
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
            label="端末の名前"
            hint={`${roomName ?? "リビング"}のタブレット など`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={errors.name}
            maxLength={40}
            autoComplete="off"
            enterKeyHint="done"
          />
          {/* 立ったまま字を打たなくて済むように、部屋の名前から作った名前を、押すだけで入れられる */}
          {suggestedName && name.trim() === "" && (
            <button
              type="button"
              onClick={() => {
                setName(suggestedName);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
              className="pressable inline-flex min-h-touch items-center self-start rounded-full border-[0.09rem] border-line-strong bg-surface px-4 text-left font-display font-extrabold text-blue-ink hover:bg-blue-wash active:bg-blue-wash"
            >
              「{suggestedName}」にする
            </button>
          )}
        </div>
        {otherError && <Notice tone="danger">{errorMessage(approve.error)}</Notice>}
        <DialogActions>
          <Button type="submit" variant="primary" busy={approve.isPending}>
            登録する
          </Button>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
