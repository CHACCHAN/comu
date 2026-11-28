import { HOME_PHOTO_MAX_COUNT, type Home } from "@comu/shared";
import { type ChangeEvent, useRef, useState } from "react";
import { errorMessage } from "../messages";
import {
  useAddHomePhoto,
  useDeleteHomePhoto,
  useHome,
  useHomePhoto,
  useUpdateHomeSettings,
} from "../queries";
import { Button } from "../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { SelectField } from "../ui/Field";
import { ImageIcon, PlusIcon, TrashIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { useToast } from "../ui/Toast";
import { prepareHomePhoto, UnreadableImageError } from "./room-image";

/** 「写真を替える間隔」の選択肢（秒）。 */
const SECONDS_CHOICES: Array<[seconds: number, label: string]> = [
  [10, "10 秒"],
  [20, "20 秒"],
  [30, "30 秒"],
  [60, "1 分"],
  [300, "5 分"],
  [600, "10 分"],
  [3600, "1 時間"],
];

/**
 * ホームの写真立てに出す写真を、入れる・削除する（管理者だけ）。替える間隔も、ここで決める。
 * 家の音と同じで、「保存する」は無い: 入れた時・削除した時に、すぐ家の画面が変わる。
 * 写真は、送る前に、この画面で縮める（撮った場所などの付いた情報は、落ちる）。
 */
export function HomePhotosDialog({ home: first, onClose }: { home: Home; onClose: () => void }) {
  const toast = useToast();
  // 入れる・削除するたびに、新しい一覧に変わる
  const home = useHome().data ?? first;
  const add = useAddHomePhoto();
  const remove = useDeleteHomePhoto();
  const update = useUpdateHomeSettings();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const room = HOME_PHOTO_MAX_COUNT - home.photos.length;
  const seconds = home.settings.photoSeconds;

  const picked = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    // 同じファイルを、続けて選び直せるようにする
    event.target.value = "";
    if (files.length === 0) return;
    setFailure(undefined);
    setBusy(true);
    let added = 0;
    let unreadable = 0;
    try {
      for (const file of files.slice(0, room)) {
        try {
          await add.mutateAsync(await prepareHomePhoto(file));
          added += 1;
        } catch (error) {
          if (!(error instanceof UnreadableImageError)) throw error;
          unreadable += 1;
        }
      }
      const notes = [
        unreadable > 0 && `開けない写真が ${unreadable} 枚ありました。`,
        files.length > room && `入れられるのは ${HOME_PHOTO_MAX_COUNT} 枚までです。`,
      ].filter(Boolean);
      if (notes.length > 0) setFailure(notes.join(""));
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
      if (added > 0) toast(`写真を ${added} 枚、入れました`);
    }
  };

  return (
    <Dialog title="写真を入れる" size="wide" onClose={onClose}>
      <DialogLead picture={<Picture kind="photo" className="h-12 w-auto" />}>
        入れた写真が、ホームの「写真」の面に、順に出ます。家じゅうの画面で、同じ写真が出ます。
      </DialogLead>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        aria-label="写真のファイル"
        tabIndex={-1}
        className="sr-only"
        onChange={picked}
      />

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="font-display font-extrabold">
          いま {home.photos.length} 枚
          <span className="pl-2 text-sm font-normal text-ink-soft">
            （{HOME_PHOTO_MAX_COUNT} 枚まで）
          </span>
        </p>
        <Button
          variant="primary"
          busy={busy}
          disabled={room <= 0}
          onClick={() => fileInput.current?.click()}
        >
          {!busy && <PlusIcon />}
          写真を追加
        </Button>
      </div>
      {failure !== undefined && <Notice tone="danger">{failure}</Notice>}
      {remove.isError && <Notice tone="danger">{errorMessage(remove.error)}</Notice>}

      {home.photos.length === 0 ? (
        <p className="flex items-center gap-3 rounded-md border-[0.12rem] border-line border-dashed px-4 py-6 text-ink-soft">
          <ImageIcon className="size-7 shrink-0" />
          まだ写真がありません。「写真を追加」から、いくつでも選べます。
        </p>
      ) : (
        <ul
          aria-label="入っている写真"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          {home.photos.map((photo, index) => (
            <PhotoCell
              key={photo.id}
              photoId={photo.id}
              number={index + 1}
              disabled={busy || remove.isPending}
              onDelete={() =>
                remove.mutate(photo.id, {
                  onSuccess: () => toast("写真を 1 枚、削除しました"),
                })
              }
            />
          ))}
        </ul>
      )}

      <div className="rounded-md bg-well px-4 py-3">
        <SelectField
          label="写真を替える間隔"
          value={String(seconds)}
          disabled={update.isPending}
          onChange={(event) =>
            update.mutate(
              { photoSeconds: Number(event.target.value) },
              { onSuccess: () => toast("写真を替える間隔を変えました") },
            )
          }
          className="bg-surface"
        >
          {(SECONDS_CHOICES.some(([value]) => value === seconds)
            ? SECONDS_CHOICES
            : [...SECONDS_CHOICES, [seconds, `${seconds} 秒`] as [number, string]].sort(
                (a, b) => a[0] - b[0],
              )
          ).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        {update.isError && (
          <div className="pt-3">
            <Notice tone="danger">{errorMessage(update.error)}</Notice>
          </div>
        )}
      </div>

      <DialogActions>
        <Button onClick={onClose}>閉じる</Button>
      </DialogActions>
    </Dialog>
  );
}

/** 入っている写真の 1 枚（小さく出す）と、削除のボタン。 */
function PhotoCell({
  photoId,
  number,
  disabled,
  onDelete,
}: {
  photoId: string;
  number: number;
  disabled: boolean;
  onDelete: () => void;
}) {
  const url = useHomePhoto(photoId);
  return (
    <li className="flex flex-col gap-2 rounded-md border-[0.09rem] border-line bg-surface p-2">
      <div className="flex aspect-4/3 items-center justify-center overflow-hidden rounded-sm bg-well">
        {url === undefined ? (
          <ImageIcon className="size-7 text-ink-soft" />
        ) : (
          <img src={url} alt={`写真 ${number}`} className="size-full animate-fade object-cover" />
        )}
      </div>
      <Button
        variant="danger-quiet"
        className="gap-1.5 px-3!"
        aria-label={`写真 ${number} を削除`}
        disabled={disabled}
        onClick={onDelete}
      >
        <TrashIcon className="size-5 shrink-0" />
        削除
      </Button>
    </li>
  );
}
