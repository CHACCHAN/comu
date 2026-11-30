import { approvePairingRequestSchema, type Room } from "@comu/shared";
import { type FormEvent, useId, useState } from "react";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { useAddCamera, useApprovePairing } from "../queries";
import { Button } from "../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { CodeField, SelectField, TextField } from "../ui/Field";
import { ChevronRightIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Picture, type PictureKind } from "../ui/Picture";
import { useToast } from "../ui/Toast";
import { CameraForm, SuggestButton } from "./CameraForm";

type Errors = { code?: string; name?: string; roomId?: string };

/** 入れた字から、番号の数字だけを 6 桁まで残す。全角の数字や、間の空白も受ける。 */
function digitsOf(input: string): string {
  return input.normalize("NFKC").replace(/\D/g, "").slice(0, 6);
}

type Kind = "tablet" | "home-assistant";

/**
 * 端末を登録する（管理者）。初めに、何を足すかを選ぶ:
 *   タブレット             … タブレットに出ている番号を入れる
 *   Home Assistant の機器 … Home Assistant にある物を選んで、部屋に置く。いま置けるのはカメラ
 *                            （HA の画面で、IP アドレスとカメラのアカウントで足した物）。カメラに限った言い方にはしない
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

/** 何を足すかを選ぶ。大きな 2 枚の札（絵・名前・一言・進む印）。 */
function Choose({ onChoose, onClose }: { onChoose: (kind: Kind) => void; onClose: () => void }) {
  return (
    <>
      <p className="font-display text-lg font-extrabold text-ink-soft md:text-xl">
        何を足しますか？
      </p>
      <Stagger className="flex flex-col gap-4">
        <Item key="tablet">
          <KindButton
            picture="tablet-code"
            label="タブレット"
            detail="タブレットに出ている 6 桁の番号を入れます"
            onClick={() => onChoose("tablet")}
          />
        </Item>
        <Item key="home-assistant">
          <KindButton
            picture="home-devices"
            label="Home Assistant の機器"
            detail="Home Assistant にある機器を、部屋に置きます。いまは、カメラを置けます"
            onClick={() => onChoose("home-assistant")}
          />
        </Item>
      </Stagger>
      <DialogActions>
        <Button onClick={onClose}>やめる</Button>
      </DialogActions>
    </>
  );
}

/** 足す物を選ぶ札。左に絵の窓、中に名前と一言、右に進む印。押すと、台へ沈む。 */
function KindButton({
  picture,
  label,
  detail,
  onClick,
}: {
  picture: PictureKind;
  label: string;
  detail: string;
  onClick: () => void;
}) {
  const detailId = useId();
  return (
    <button
      type="button"
      aria-label={label}
      aria-describedby={detailId}
      onClick={onClick}
      className="chunky tone-surface group flex min-h-touch-xl w-full items-center gap-4 rounded-lg p-3 pr-4 text-left [--depth:0.36rem] md:gap-5 md:pr-5"
    >
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-md bg-well px-3 py-2.5 md:px-4 md:py-3"
      >
        <Picture kind={picture} className="h-11 w-auto md:h-14" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-display text-xl font-extrabold leading-snug md:text-2xl">
          {label}
        </span>
        <span id={detailId} className="text-sm leading-snug text-ink-soft md:text-base">
          {detail}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-frame text-on-frame transition-transform duration-300 ease-spring group-active:translate-x-1 md:size-13"
      >
        <ChevronRightIcon className="size-6 md:size-7" />
      </span>
    </button>
  );
}

/** Home Assistant にある機器を、部屋に置く。いま置けるのはカメラ。 */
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
  const add = useAddCamera();
  return (
    <>
      <DialogLead picture={<Picture kind="home-devices" className="h-14 w-auto" />}>
        Home Assistant
        にある機器を、部屋に置きます。いまは、カメラを置けます。機器そのもの（カメラなら、IP
        アドレスとカメラのアカウント）は、先に Home Assistant の画面で足しておきます。
      </DialogLead>
      <CameraForm
        rooms={rooms}
        busy={add.isPending}
        failure={add.error}
        submitLabel="登録する"
        cancelLabel="もどる"
        onCancel={onBack}
        onSubmit={(fields) =>
          add.mutate(fields, {
            onSuccess: (camera) => {
              toast(`カメラ「${camera.name}」を登録しました`);
              onClose();
            },
          })
        }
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
          <Button type="submit" variant="primary" busy={approve.isPending}>
            登録する
          </Button>
          <Button onClick={onBack}>もどる</Button>
        </DialogActions>
      </form>
    </>
  );
}
