import { type Room, saveRoomRequestSchema } from "@comu/shared";
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { isApiError } from "../../api";
import { errorMessage } from "../../messages";
import {
  useDeleteRoom,
  useLlmAvailable,
  useRoomImage,
  useRoomPictures,
  useRooms,
  useSaveRoom,
  useSaveRoomImage,
} from "../../queries";
import { Button } from "../../ui/Button";
import { WARM_WELL } from "../../ui/Card";
import { cx } from "../../ui/cx";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { TextField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { ImageIcon, PencilIcon, TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { Plate } from "../../ui/Plate";
import { RoomPhoto } from "../../ui/RoomPhoto";
import { RoomPicture } from "../../ui/RoomPicture";
import { roomPictureKind } from "../../ui/room-picture";
import { useToast } from "../../ui/Toast";
import { RoomPictureStep } from "./RoomPictureStep";
import { prepareRoomImage } from "./room-image";
import { trimPicture } from "./room-picture";

/** よくある部屋の名前。新しく作る時に、押すだけで入れられる（もうある名前は出さない）。 */
const COMMON_NAMES = ["リビング", "キッチン", "ダイニング", "寝室", "こども部屋", "書斎", "玄関"];

/**
 * 部屋の画像を、どうするか。保存するまでは、画面の中だけの話。
 * `new` は、選んで縮めた画像（`url` は、その場で見せるための URL）。
 */
type ImageChoice =
  | { kind: "keep" }
  | { kind: "new"; image: Blob; url: string }
  | { kind: "remove" };

type Props = {
  /** 変える部屋。無ければ、新しく作る。 */
  room?: Room;
  /** この部屋にある端末（タブレット・カメラ）の数。端末がある部屋は削除できない。 */
  deviceCount: number;
  onClose: () => void;
};

/**
 * 部屋を追加する・名前や画像を変える・削除する。
 * LLM が使える時（api に接続先が入れてある時）は、画像の所に「絵を作る」が出て、部屋の名前から、絵の候補を作れる。
 */
export function RoomDialog({ room, deviceCount, onClose }: Props) {
  const toast = useToast();
  const save = useSaveRoom();
  const saveImage = useSaveRoomImage();
  const remove = useDeleteRoom();
  const [name, setName] = useState(room?.name ?? "");
  const [nameError, setNameError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  // 追加はできたが、画像を入れる所で失敗した時の、できた部屋。もう一度押した時に、部屋を作り直さない
  const [added, setAdded] = useState<Room>();
  const taken = new Set((useRooms().data ?? []).map((other) => other.name));
  const suggestions = room || added ? [] : COMMON_NAMES.filter((common) => !taken.has(common));

  const [choice, setChoice] = useState<ImageChoice>({ kind: "keep" });
  const [preparing, setPreparing] = useState(false);
  const [imageError, setImageError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  // 絵を作る所（LLM）。開いている間は、ダイアログの中身が、候補の格子に入れ替わる
  const canDraw = useLlmAvailable() === true;
  // 返ってきた絵は、見せる前に、周りの余白を切り詰める（LLM は、小さめに描く）
  const drawing = useRoomPictures(trimPicture);
  const [picking, setPicking] = useState(false);
  const savedImage = useRoomImage(room);
  const image =
    choice.kind === "new" ? choice.url : choice.kind === "keep" ? savedImage : undefined;
  // その場で見せるための URL は、要らなくなったら手放す（選び直した時・閉じた時）
  const previewUrl = choice.kind === "new" ? choice.url : undefined;
  useEffect(() => {
    if (previewUrl === undefined) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const pickImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 同じファイルを、続けて選び直せるようにする
    event.target.value = "";
    if (file === undefined) return;
    setImageError(undefined);
    setPreparing(true);
    try {
      const prepared = await prepareRoomImage(file);
      setChoice({ kind: "new", image: prepared, url: URL.createObjectURL(prepared) });
    } catch {
      setImageError("この画像は開けませんでした。写真（JPEG）か PNG の画像を選んでください。");
    } finally {
      setPreparing(false);
    }
  };

  const startDrawing = () => {
    const parsed = saveRoomRequestSchema.safeParse({ name });
    if (!parsed.success) {
      // 絵は、部屋の名前から作る
      setNameError("先に、部屋の名前を、40 文字までで入れてください。");
      return;
    }
    setNameError(undefined);
    setImageError(undefined);
    setPicking(true);
    drawing.mutate({ name: parsed.data.name });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = saveRoomRequestSchema.safeParse({ name });
    if (!parsed.success) {
      setNameError("部屋の名前を、40 文字までで入れてください。");
      return;
    }
    setNameError(undefined);
    const before = room ?? added;
    const renamed = before === undefined || parsed.data.name !== before.name;
    if (!renamed && choice.kind === "keep") {
      onClose();
      return;
    }
    try {
      // 名前が先（新しい部屋は、作ってからでないと、画像を入れられない）
      let saved = before;
      if (renamed) {
        saved = await save.mutateAsync({ id: before?.id, name: parsed.data.name });
        if (room === undefined) setAdded(saved);
      }
      if (saved !== undefined && choice.kind !== "keep") {
        await saveImage.mutateAsync({
          id: saved.id,
          image: choice.kind === "new" ? choice.image : null,
        });
      }
    } catch (error) {
      // 名前の重なりは、欄のすぐ下で言う。そのほかの失敗は、下の知らせ（Notice）が出す
      if (isApiError(error, "room_name_taken")) setNameError(errorMessage(error));
      return;
    }
    toast(
      room === undefined
        ? `部屋「${parsed.data.name}」を追加しました`
        : choice.kind === "keep"
          ? "部屋の名前を変えました"
          : renamed
            ? "部屋の名前と画像を変えました"
            : choice.kind === "new"
              ? "部屋の画像を変えました"
              : "部屋の画像を外しました",
    );
    onClose();
  };
  const failure =
    save.isError && !isApiError(save.error, "room_name_taken")
      ? save.error
      : saveImage.isError
        ? saveImage.error
        : null;

  if (room && confirming) {
    return (
      <Dialog tone="danger" title={`部屋「${room.name}」を削除しますか？`} onClose={onClose}>
        <DialogLead tone="danger" picture={<Picture kind="bin" className="h-14 w-auto" />}>
          削除した部屋は、元に戻せません。
        </DialogLead>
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

  if (picking) {
    return (
      <Dialog title="部屋の絵を作る" onClose={onClose}>
        <RoomPictureStep
          name={name.trim()}
          drawing={drawing}
          onChoose={(picture) => {
            setChoice({ kind: "new", image: picture, url: URL.createObjectURL(picture) });
            setPicking(false);
          }}
          onBack={() => setPicking(false)}
        />
      </Dialog>
    );
  }

  return (
    <Dialog title={room ? "部屋の変更" : "部屋を追加"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <RoomPreview name={name} image={image} />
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
        {suggestions.length > 0 && (
          <FieldGroup tone="plain" legend="名前の候補" hint="押して入れることもできます">
            <div className="flex flex-wrap gap-2">
              {suggestions.map((common) => (
                <Button
                  key={common}
                  variant="quiet"
                  className="px-4!"
                  aria-pressed={name === common}
                  onClick={() => {
                    setName(common);
                    setNameError(undefined);
                  }}
                >
                  {common}
                </Button>
              ))}
            </div>
          </FieldGroup>
        )}
        <FieldGroup
          tone="plain"
          legend="部屋の画像"
          showLegend
          hint="写真や絵を入れると、部屋のカードに出ます。入れなければ、名前に合った絵が出ます。"
        >
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            aria-label="部屋の画像のファイル"
            tabIndex={-1}
            className="sr-only"
            onChange={pickImage}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button busy={preparing} onClick={() => fileInput.current?.click()}>
              {!preparing && <ImageIcon className="size-5 shrink-0" />}
              {image === undefined ? "画像を選ぶ" : "ほかの画像にする"}
            </Button>
            {canDraw && (
              <Button onClick={startDrawing}>
                <PencilIcon className="size-5 shrink-0" />
                絵を作る
              </Button>
            )}
            {image !== undefined && (
              <Button
                variant="quiet"
                onClick={() => {
                  setImageError(undefined);
                  // まだ保存していない画像を外した時は、元のまま。保存してある画像は、保存する時に外す
                  setChoice(room?.imageVersion ? { kind: "remove" } : { kind: "keep" });
                }}
              >
                画像を外す
              </Button>
            )}
          </div>
          {imageError && <Notice tone="danger">{imageError}</Notice>}
        </FieldGroup>
        {failure !== null && <Notice tone="danger">{errorMessage(failure)}</Notice>}
        <DialogActions>
          <Button type="submit" variant="primary" busy={save.isPending || saveImage.isPending}>
            {room ? "保存する" : "追加する"}
          </Button>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>

      {room &&
        (deviceCount > 0 ? (
          <Notice>
            この部屋には端末（タブレット・カメラ）が {deviceCount}{" "}
            台あるので、削除できません。削除するには、先に端末を別の部屋へ移すか、端末を削除してください。
          </Notice>
        ) : (
          <Button variant="danger-quiet" className="self-start" onClick={() => setConfirming(true)}>
            <TrashIcon className="size-5 shrink-0" />
            この部屋を削除する
          </Button>
        ))}
    </Dialog>
  );
}

/**
 * 入れている名前と画像で、部屋がどう出るかを、その場で見せる（絵か画像と、名札）。
 * 名前に入っている言葉で絵が変わる（リビングならソファ、キッチンならなべ）。変わる時は、跳ねて入れ替わる。
 */
function RoomPreview({ name, image }: { name: string; image: string | undefined }) {
  const shown = name.trim();
  return (
    <div
      aria-hidden="true"
      className={cx(
        "flex items-center gap-4 rounded-md p-3 transition-colors duration-300",
        shown ? WARM_WELL : "bg-well",
      )}
    >
      <span className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface">
        {image === undefined ? (
          <span key={roomPictureKind(shown)} className="flex animate-pop">
            <RoomPicture name={shown} lit={shown !== ""} className="h-12 w-auto" />
          </span>
        ) : (
          <RoomPhoto key={image} src={image} />
        )}
      </span>
      {shown ? (
        <Plate size="lg" className="min-w-0">
          {shown}
        </Plate>
      ) : // まだ名前が無い間は、表札の所を空けておく（絵だけ）
      null}
    </div>
  );
}
