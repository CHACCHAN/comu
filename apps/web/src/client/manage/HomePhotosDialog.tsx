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
import { cx } from "../../ui/cx";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { SelectField } from "../../ui/Field";
import { CheckIcon, ImageIcon, PlusIcon, TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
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
 * ホームの写真立てに出す写真を、入れる・削除する（管理者だけ）。替える間隔も、ここで決める。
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
        {selecting ? (
          <p className="font-display font-extrabold" aria-live="polite">
            {selected.size === 0
              ? "削除する写真を、押して選んでください"
              : `${selected.size} 枚を選んでいます`}
          </p>
        ) : (
          <p className="font-display font-extrabold">
            いま {home.photos.length} 枚
            <span className="pl-2 text-sm font-normal text-ink-soft">
              （{HOME_PHOTO_MAX_COUNT} 枚まで）
            </span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {selecting ? (
            <>
              <Button
                variant="danger"
                className="gap-1.5"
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
            </>
          ) : (
            <>
              {home.photos.length > 0 && (
                <Button
                  variant="quiet"
                  className="gap-1.5"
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
            </>
          )}
        </div>
      </div>
      {failure !== undefined && <Notice tone="danger">{failure}</Notice>}

      {home.photos.length === 0 ? (
        <p className="flex items-center gap-3 rounded-md border-[0.12rem] border-line border-dashed px-4 py-6 text-ink-soft">
          <ImageIcon className="size-7 shrink-0" />
          まだ写真がありません。「写真を追加」から、いくつでも選べます。
        </p>
      ) : (
        <ul
          aria-label="入っている写真"
          className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6"
        >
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

/**
 * 入っている写真の 1 枚（小さく出す）。「選んで削除」の間は、押すと選ぶ・外すボタンになり、
 * 選んだ写真は、青い枠と印で見せる（色だけでなく、印でも分かるように）。
 */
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
  const url = useHomePhoto(photoId);
  const picture = (
    <span className="flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-sm bg-well">
      {url === undefined ? (
        <ImageIcon className="size-7 text-ink-soft" />
      ) : (
        <img src={url} alt={`写真 ${number}`} className="size-full animate-fade object-cover" />
      )}
    </span>
  );
  if (!selecting) return <li className="flex">{picture}</li>;
  return (
    <li className="flex">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`写真 ${number}`}
        disabled={disabled}
        onClick={onToggle}
        className={cx(
          "pressable relative flex w-full rounded-md p-1 outline-offset-2 transition-transform duration-200",
          selected ? "scale-[0.94] bg-frame" : "bg-transparent",
        )}
      >
        {picture}
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-2 right-2 flex size-8 items-center justify-center rounded-full border-[0.14rem] border-surface shadow-[var(--shadow-raised)]",
            selected ? "animate-pop bg-frame text-on-frame" : "bg-surface/80",
          )}
        >
          {selected && <CheckIcon className="size-5" />}
        </span>
      </button>
    </li>
  );
}
