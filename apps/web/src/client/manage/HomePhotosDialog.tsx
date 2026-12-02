import { HOME_PHOTO_MAX_COUNT, type Home } from "@comu/shared";
import { type ChangeEvent, useRef, useState } from "react";
import { errorMessage } from "../../messages";
import {
  useAddHomePhoto,
  useDeleteHomePhoto,
  useHome,
  useHomePhoto,
  useUpdateHomeSettings,
} from "../../queries";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions, DialogBar, DialogLead, DialogNote } from "../../ui/Dialog";
import { SelectField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { ImageIcon, PlusIcon, TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { PhotoGrid, PhotoTile } from "../../ui/PhotoGrid";
import { Picture } from "../../ui/Picture";
import { useToast } from "../../ui/Toast";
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
 * キオスクのホームの写真立てに出す写真を、入れる・削除する（管理者だけ）。替える間隔も、ここで決める。
 * 家の音と同じで、「保存する」は無い: 入れた時・削除した時に、すぐ家の画面が変わる。
 * 写真は、送る前に、この画面で縮める（撮った場所などの付いた情報は、落ちる）。
 * 写真は、小さく、すき間なく並べる（1 枚ごとの削除のボタンは置かない。送る量が増えるので）。
 * 削除は「選んで削除」から: 写真を押して選び、「N 枚を削除」でまとめて削除する。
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
  /** 「選んで削除」の間だけ、選んだ写真の id の集まり。null は、選んでいない（ふつうの）時。 */
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const selecting = selected !== null;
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

  const toggle = (photoId: string) =>
    setSelected((current) => {
      if (current === null) return current;
      const next = new Set(current);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });

  /** 選んだ写真を、1 枚ずつ削除する。途中で失敗したら、残りは選んだままにする。 */
  const deleteSelected = async () => {
    if (selected === null || selected.size === 0) return;
    setFailure(undefined);
    setDeleting(true);
    let deleted = 0;
    try {
      for (const photoId of selected) {
        await remove.mutateAsync(photoId);
        deleted += 1;
        setSelected((current) => {
          if (current === null) return current;
          const next = new Set(current);
          next.delete(photoId);
          return next;
        });
      }
      setSelected(null);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setDeleting(false);
      if (deleted > 0) toast(`写真を ${deleted} 枚、削除しました`);
    }
  };

  return (
    <Dialog title="キオスクのホームの写真" size="wide" onClose={onClose}>
      <DialogLead picture={<Picture kind="photo" className="h-12 w-auto" />}>
        入れた写真が、キオスクのホームの「写真」の面に、順に出ます。どのキオスクにも、同じ写真が出ます。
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

      {selecting ? (
        <DialogBar
          live
          lead={
            selected.size === 0
              ? "削除する写真を、押して選んでください"
              : `${selected.size} 枚を選んでいます`
          }
        >
          <Button
            variant="danger"
            busy={deleting}
            disabled={selected.size === 0}
            onClick={() => void deleteSelected()}
          >
            {!deleting && <TrashIcon className="size-5 shrink-0" />}
            {selected.size === 0 ? "削除" : `${selected.size} 枚を削除`}
          </Button>
          <Button disabled={deleting} onClick={() => setSelected(null)}>
            やめる
          </Button>
        </DialogBar>
      ) : (
        <DialogBar
          lead={`いま ${home.photos.length} 枚`}
          note={`（${HOME_PHOTO_MAX_COUNT} 枚まで）`}
        >
          {home.photos.length > 0 && (
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => {
                setFailure(undefined);
                setSelected(new Set());
              }}
            >
              <TrashIcon className="size-5 shrink-0" />
              選んで削除
            </Button>
          )}
          <Button
            variant="primary"
            busy={busy}
            disabled={room <= 0}
            onClick={() => fileInput.current?.click()}
          >
            {!busy && <PlusIcon />}
            写真を追加
          </Button>
        </DialogBar>
      )}
      {failure !== undefined && <Notice tone="danger">{failure}</Notice>}

      {home.photos.length === 0 ? (
        <DialogNote boxed icon={<ImageIcon className="size-7 shrink-0" />}>
          まだ写真がありません。「写真を追加」から、いくつでも選べます。
        </DialogNote>
      ) : (
        <PhotoGrid aria-label="入っている写真">
          {home.photos.map((photo, index) => (
            <PhotoCell
              key={photo.id}
              photoId={photo.id}
              number={index + 1}
              selecting={selecting}
              selected={selected?.has(photo.id) ?? false}
              disabled={deleting}
              onToggle={() => toggle(photo.id)}
            />
          ))}
        </PhotoGrid>
      )}

      <FieldGroup legend="写真の替わり方">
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
        {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
      </FieldGroup>

      <DialogActions>
        <Button onClick={onClose}>閉じる</Button>
      </DialogActions>
    </Dialog>
  );
}

/** 入っている写真の 1 枚（小さく出す）。「選んで削除」の間は、押すと選ぶ・外すボタンになる。 */
function PhotoCell({
  photoId,
  number,
  selecting,
  selected,
  disabled,
  onToggle,
}: {
  photoId: string;
  number: number;
  selecting: boolean;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <PhotoTile
      src={useHomePhoto(photoId)}
      alt={`写真 ${number}`}
      selected={selected}
      disabled={disabled}
      onToggle={selecting ? onToggle : undefined}
    />
  );
}
