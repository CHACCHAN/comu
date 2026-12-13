import { approvePairingRequestSchema, type Room } from "@comu/shared";
import { type FormEvent, useState } from "react";
import { isApiError } from "../../api";
import { errorMessage } from "../../messages";
import { useAddCamera, useAddSwitch, useApprovePairing } from "../../queries";
import { SWITCH_WORDS } from "../../status-words";
import { ActionButton } from "../../ui/ActionButton";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { CodeField, SelectField, TextField } from "../../ui/Field";
import { LineList, LineRow } from "../../ui/LineList";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { useToast } from "../../ui/Toast";
import { HomeAssistantForm, SuggestButton } from "./HomeAssistantForm";

type Errors = { code?: string; name?: string; roomId?: string };

/** 入れた字から、番号の数字だけを 6 桁まで残す。全角の数字や、間の空白も受ける。 */
function digitsOf(input: string): string {
  return input.normalize("NFKC").replace(/\D/g, "").slice(0, 6);
}

type Kind = "tablet" | "home-assistant";

/**
 * 端末を登録する（管理者）。初めに、何を足すかを選ぶ:
 *   タブレット             … タブレットに出ている番号を入れる
 *   Home Assistant の機器 … Home Assistant にある物を選んで、部屋に置く。いま置けるのは、カメラ・照明・スイッチ
 *                            （HA の画面で足した物）。どれかに限った言い方にはしない
 */
export function AddDeviceDialog({ rooms, onClose }: { rooms: Room[]; onClose: () => void }) {
  const [kind, setKind] = useState<Kind | null>(null);
  const back = () => setKind(null);
  const title =
    kind === "tablet"
      ? "タブレットを追加"
      : kind === "home-assistant"
        ? "Home Assistant の機器を追加"
        : "端末を追加";
  return (
    <Dialog title={title} onClose={onClose}>
      {kind === "tablet" ? (
        <AddTablet rooms={rooms} onBack={back} onClose={onClose} />
      ) : kind === "home-assistant" ? (
        <AddFromHomeAssistant rooms={rooms} onBack={back} onClose={onClose} />
      ) : (
        <Choose onChoose={setKind} onClose={onClose} />
      )}
    </Dialog>
  );
}

/** 何を足すかを選ぶ。2 つの行（名前と 1 言）のどちらかを押して、進む。 */
function Choose({ onChoose, onClose }: { onChoose: (kind: Kind) => void; onClose: () => void }) {
  return (
    <>
      <LineList aria-label="追加する物">
        <LineRow
          key="tablet"
          label="タブレット"
          title="タブレット"
          detail="6 桁の番号を入れます"
          onOpen={() => onChoose("tablet")}
        />
        <LineRow
          key="home-assistant"
          label="Home Assistant の機器"
          title="Home Assistant の機器"
          detail="カメラ・照明・スイッチを置けます"
          onOpen={() => onChoose("home-assistant")}
        />
      </LineList>
      <DialogActions>
        <Button onClick={onClose}>やめる</Button>
      </DialogActions>
    </>
  );
}

/**
 * Home Assistant にある機器を、部屋に置く。1 つの一覧から選び、カメラは `POST /api/cameras`、
 * 照明とスイッチは `POST /api/switches` で置く。
 */
function AddFromHomeAssistant({
  rooms,
  onBack,
  onClose,
}: {
  rooms: Room[];
  onBack: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const addCamera = useAddCamera();
  const addSwitch = useAddSwitch();
  // 最後に頼んだ方の失敗だけを出す
  const [failure, setFailure] = useState<unknown>(null);
  const done = (text: string) => {
    toast(text);
    onClose();
  };
  return (
    <>
      <DialogLead picture={<Picture kind="home-devices" className="h-14 w-auto" />}>
        機器は、先に Home Assistant の画面で足しておきます。
      </DialogLead>
      <HomeAssistantForm
        rooms={rooms}
        mode={{ kind: "add" }}
        busy={addCamera.isPending || addSwitch.isPending}
        failure={failure}
        submitLabel="登録する"
        cancelLabel="もどる"
        onCancel={onBack}
        onSubmit={({ kind, ...fields }) => {
          setFailure(null);
          if (kind === "camera") {
            addCamera.mutate(fields, {
              onSuccess: (camera) => done(`カメラ「${camera.name}」を登録しました`),
              onError: setFailure,
            });
          } else {
            addSwitch.mutate(fields, {
              onSuccess: (item) =>
                done(`${SWITCH_WORDS[item.kind].noun}「${item.name}」を登録しました`),
              onError: setFailure,
            });
          }
        }}
      />
    </>
  );
}

/** タブレットに出ている番号を入れて、タブレットを登録する。 */
function AddTablet({
  rooms,
  onBack,
  onClose,
}: {
  rooms: Room[];
  onBack: () => void;
  onClose: () => void;
}) {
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
    <>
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
            <SuggestButton
              onClick={() => {
                setName(suggestedName);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
            >
              「{suggestedName}」にする
            </SuggestButton>
          )}
        </div>
        {otherError && <Notice tone="danger">{errorMessage(approve.error)}</Notice>}
        <DialogActions>
          <ActionButton type="submit" busy={approve.isPending} failed={approve.isError}>
            登録する
          </ActionButton>
          <Button onClick={onBack}>もどる</Button>
        </DialogActions>
      </form>
    </>
  );
}
