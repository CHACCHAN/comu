import {
  SOUND_EFFECT_MAX_COUNT,
  SOUND_EFFECT_NAME_MAX,
  SOUND_MAX_BYTES,
  type SoundEffect,
  soundEffectNameSchema,
} from "@comu/shared";
import { type ChangeEvent, type FormEvent, useEffect, useId, useRef, useState } from "react";
import { decodeSound, previewSoundEffect } from "../../calls/sounds";
import { errorMessage } from "../../messages";
import {
  fetchSoundEffectFile,
  useAddSoundEffect,
  useDeleteSoundEffect,
  useSoundEffects,
} from "../../queries";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { TextField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { CheckIcon, PlayIcon, PlusIcon, StopIcon, TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { Spinner } from "../../ui/Spinner";
import { SmallChip } from "../../ui/Status";
import { useToast } from "../../ui/Toast";

/**
 * サウンドパネルの効果音を、足す・外す（管理者だけ）。初めから入っている音は、外せない。
 * 家の音と同じで、「保存する」は無い: 足した時・外した時に、すぐ家じゅうのサウンドパネルが変わる。
 */
export function SoundEffectsDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const effects = useSoundEffects();
  const add = useAddSoundEffect();
  const remove = useDeleteSoundEffect();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  const [addFailure, setAddFailure] = useState<string>();
  const [removeFailure, setRemoveFailure] = useState<{ id: string; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const list = effects.data ?? [];
  const full = list.filter((effect) => effect.kind === "file").length >= SOUND_EFFECT_MAX_COUNT;

  // 試しに鳴らしている音。ほかの音を鳴らす時・閉じる時に止める
  const [playing, setPlaying] = useState<string | null>(null);
  const stopPlaying = useRef<(() => void) | null>(null);
  const stop = () => {
    stopPlaying.current?.();
    stopPlaying.current = null;
    setPlaying(null);
  };
  useEffect(() => () => stopPlaying.current?.(), []);
  const listen = (effect: SoundEffect) => {
    const wasPlaying = playing === effect.id;
    stop();
    if (wasPlaying) return;
    setPlaying(effect.id);
    stopPlaying.current = previewSoundEffect(effect, fetchSoundEffectFile, () => {
      stopPlaying.current = null;
      setPlaying(null);
    });
  };

  /** 名前を確かめてから、ファイルを選ぶ画面を開く。 */
  const choose = (event: FormEvent) => {
    event.preventDefault();
    setAddFailure(undefined);
    if (!soundEffectNameSchema.safeParse(name).success) {
      setNameError(`音の名前を、${SOUND_EFFECT_NAME_MAX} 文字までで入れてください。`);
      return;
    }
    setNameError(undefined);
    fileInput.current?.click();
  };

  const picked = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 同じファイルを、続けて選び直せるようにする
    event.target.value = "";
    if (file === undefined) return;
    stop();
    if (file.size > SOUND_MAX_BYTES) {
      setAddFailure("この音は大きすぎます。2 MB までの音を選んでください。");
      return;
    }
    setAdding(true);
    try {
      // 送る前に、このブラウザで鳴らせるかを確かめる
      try {
        await decodeSound(await file.arrayBuffer());
      } catch {
        setAddFailure("この音は開けませんでした。MP3 か WAV の音を選んでください。");
        return;
      }
      const effect = await add.mutateAsync({ name: name.trim(), file });
      toast(`「${effect.name}」を足しました`);
      setName("");
    } catch (error) {
      setAddFailure(errorMessage(error));
    } finally {
      setAdding(false);
    }
  };

  const drop = (effect: SoundEffect) => {
    if (playing === effect.id) stop();
    setRemoveFailure(null);
    remove.mutate(effect.id, {
      onSuccess: () => toast(`「${effect.name}」を外しました`),
      onError: (error) => setRemoveFailure({ id: effect.id, text: errorMessage(error) }),
    });
  };
  const removingId = remove.isPending ? remove.variables : undefined;

  return (
    <Dialog title="効果音" onClose={onClose}>
      <DialogLead picture={<Picture kind="bell" lit className="h-12 w-auto" />}>
        部屋を開いて「音を鳴らす」を押すと、ここにある音を、その部屋のタブレットで鳴らせます。音のファイル（MP3・WAV
        など）に名前を付けて、{SOUND_EFFECT_MAX_COUNT} 個まで足せます。
      </DialogLead>

      {effects.data === undefined ? (
        effects.isError ? (
          <Notice tone="danger">{errorMessage(effects.error)}</Notice>
        ) : (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        )
      ) : (
        <ul aria-label="入っている効果音" className="flex flex-col gap-2">
          {list.map((effect) => (
            <EffectRow
              key={effect.id}
              effect={effect}
              playing={playing === effect.id}
              removing={removingId === effect.id}
              disabled={adding || remove.isPending}
              failure={removeFailure?.id === effect.id ? removeFailure.text : undefined}
              onListen={() => listen(effect)}
              onRemove={() => drop(effect)}
            />
          ))}
        </ul>
      )}

      <form noValidate onSubmit={choose} aria-label="効果音を足す">
        <FieldGroup legend="効果音を足す">
          <input
            ref={fileInput}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a"
            aria-label="効果音のファイル"
            tabIndex={-1}
            className="sr-only"
            onChange={picked}
          />
          <TextField
            label="足す音の名前"
            hint="サウンドパネルのボタンに出る名前です（例: ごはんだよ）。"
            value={name}
            maxLength={SOUND_EFFECT_NAME_MAX}
            error={nameError}
            disabled={full}
            onChange={(event) => setName(event.target.value)}
          />
          {full ? (
            <Notice>
              効果音が、もういっぱいです（{SOUND_EFFECT_MAX_COUNT}{" "}
              個）。足す時は、どれかを外してください。
            </Notice>
          ) : (
            <Button type="submit" variant="primary" className="self-start" busy={adding}>
              <PlusIcon className="size-5 shrink-0" />
              音のファイルを選んで足す
            </Button>
          )}
          {addFailure && <Notice tone="danger">{addFailure}</Notice>}
        </FieldGroup>
      </form>

      <DialogActions>
        <Button onClick={onClose}>閉じる</Button>
      </DialogActions>
    </Dialog>
  );
}

/** 効果音の 1 つ分: 名前と、初めからの音か入れた音か。聞く・外す（入れた音だけ）。 */
function EffectRow({
  effect,
  playing,
  removing,
  disabled,
  failure,
  onListen,
  onRemove,
}: {
  effect: SoundEffect;
  playing: boolean;
  removing: boolean;
  disabled: boolean;
  failure: string | undefined;
  onListen: () => void;
  onRemove: () => void;
}) {
  const nameId = useId();
  const custom = effect.kind === "file";
  return (
    <li className="flex flex-col gap-2 rounded-md bg-well px-3 py-2.5" aria-labelledby={nameId}>
      <div className="flex min-h-touch flex-wrap items-center justify-end gap-2">
        <div className="flex min-w-32 flex-1 flex-col items-start gap-0.5">
          <span id={nameId} className="max-w-full truncate font-display text-lg font-extrabold">
            {effect.name}
          </span>
          {custom ? (
            <SmallChip icon={<CheckIcon />}>入れた音</SmallChip>
          ) : (
            <span className="text-ink-soft">初めからの音</span>
          )}
        </div>
        <ListenButton name={effect.name} playing={playing} onClick={onListen} />
        {custom && (
          <Button
            variant="danger-quiet"
            className="px-3!"
            aria-label={`「${effect.name}」を外す`}
            busy={removing}
            disabled={disabled && !removing}
            onClick={onRemove}
          >
            <TrashIcon className="size-5 shrink-0" />
            外す
          </Button>
        )}
      </div>
      {failure && <Notice tone="danger">{failure}</Notice>}
    </li>
  );
}

/** 音を、試しに聞く・止める。 */
function ListenButton({
  name,
  playing,
  onClick,
}: {
  name: string;
  playing: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="quiet"
      className="px-3!"
      aria-label={playing ? `「${name}」を止める` : `「${name}」を聞く`}
      onClick={onClick}
    >
      {playing ? (
        <StopIcon className="size-5 shrink-0" />
      ) : (
        <PlayIcon className="size-5 shrink-0" />
      )}
      {playing ? "止める" : "聞く"}
    </Button>
  );
}
