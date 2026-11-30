import { SOUND_MAX_BYTES, type SoundSlot } from "@comu/shared";
import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { decodeSound, dropCustomSound, previewSound, putCustomSound } from "../calls/sounds";
import { errorMessage } from "../messages";
import { useSaveSound, useSounds } from "../queries";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { PlayIcon, StopIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { useToast } from "../ui/Toast";

/** 変えられる音。上から、よく耳にする順。 */
const SLOTS: Array<{ slot: SoundSlot; name: string; detail: string }> = [
  { slot: "ring", name: "呼び出し音", detail: "呼び出された時に、出るまで繰り返し鳴ります。" },
  {
    slot: "ringback",
    name: "呼び出し中の音",
    detail: "呼び出している側で、相手が出るまで繰り返し鳴ります。",
  },
  {
    slot: "broadcast",
    name: "放送の始まりの音",
    detail: "放送が流れ始める時に、1 度鳴ります。",
  },
  {
    slot: "auto-answer",
    name: "自動で出た時の音",
    detail: "自動応答のタブレットが、呼び出しに出た時に、1 度鳴ります。",
  },
  { slot: "end", name: "終わりの音", detail: "通話や放送が終わった時に、1 度鳴ります。" },
];

/**
 * 家の音を変える（管理者だけ）。音のファイルを入れると、家じゅうの画面で、その音が鳴る。
 * 部屋の画像と違って、「保存する」は無い: 選んだ時・戻した時に、すぐ変わる（1 つずつ、聞いて確かめながら変える）。
 */
export function SoundsDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const save = useSaveSound();
  const customSlots = new Set((useSounds().data ?? []).map((sound) => sound.slot));
  const fileInput = useRef<HTMLInputElement>(null);
  /** ファイルを選んでいる所（選ぶ画面は 1 つを使い回す）。 */
  const picking = useRef<SoundSlot | null>(null);
  const [busy, setBusy] = useState<SoundSlot | null>(null);
  const [failure, setFailure] = useState<{ slot: SoundSlot; text: string } | null>(null);

  // 試しに鳴らしている音。ほかの音を鳴らす時・閉じる時に止める
  const [playing, setPlaying] = useState<SoundSlot | null>(null);
  const stopPlaying = useRef<(() => void) | null>(null);
  const stop = () => {
    stopPlaying.current?.();
    stopPlaying.current = null;
    setPlaying(null);
  };
  useEffect(() => () => stopPlaying.current?.(), []);
  const listen = (slot: SoundSlot) => {
    const wasPlaying = playing === slot;
    stop();
    if (wasPlaying) return;
    setPlaying(slot);
    stopPlaying.current = previewSound(slot, () => {
      stopPlaying.current = null;
      setPlaying(null);
    });
  };

  const choose = (slot: SoundSlot) => {
    picking.current = slot;
    fileInput.current?.click();
  };

  const picked = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const slot = picking.current;
    // 同じファイルを、続けて選び直せるようにする
    event.target.value = "";
    if (file === undefined || slot === null) return;
    const name = SLOTS.find((row) => row.slot === slot)?.name ?? "";
    stop();
    setFailure(null);
    if (file.size > SOUND_MAX_BYTES) {
      setFailure({ slot, text: "この音は大きすぎます。2 MB までの音を選んでください。" });
      return;
    }
    setBusy(slot);
    try {
      // 送る前に、このブラウザで鳴らせるかを確かめる
      let buffer: AudioBuffer;
      try {
        buffer = await decodeSound(await file.arrayBuffer());
      } catch {
        setFailure({ slot, text: "この音は開けませんでした。MP3 か WAV の音を選んでください。" });
        return;
      }
      const sound = await save.mutateAsync({ slot, file });
      if (sound !== null) putCustomSound(sound, buffer);
      toast(`「${name}」を変えました`);
    } catch (error) {
      setFailure({ slot, text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const reset = async (slot: SoundSlot, name: string) => {
    stop();
    setFailure(null);
    setBusy(slot);
    try {
      await save.mutateAsync({ slot, file: null });
      dropCustomSound(slot);
      toast(`「${name}」を、初めの音に戻しました`);
    } catch (error) {
      setFailure({ slot, text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog title="音を変える" onClose={onClose}>
      <DialogLead picture={<Picture kind="bell" lit className="h-12 w-auto" />}>
        音のファイル（MP3・WAV
        など）を入れると、家じゅうの画面で、その音が鳴ります。選ぶと、すぐに変わります。
      </DialogLead>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a"
        aria-label="音のファイル"
        tabIndex={-1}
        className="sr-only"
        onChange={picked}
      />
      <ul className="flex flex-col gap-3">
        {SLOTS.map(({ slot, name, detail }) => (
          <SoundRow
            key={slot}
            name={name}
            detail={detail}
            custom={customSlots.has(slot)}
            playing={playing === slot}
            busy={busy === slot}
            disabled={busy !== null}
            failure={failure?.slot === slot ? failure.text : undefined}
            onListen={() => listen(slot)}
            onChoose={() => choose(slot)}
            onReset={() => void reset(slot, name)}
          />
        ))}
      </ul>
      <DialogActions>
        <Button onClick={onClose}>閉じる</Button>
      </DialogActions>
    </Dialog>
  );
}

/** 音の 1 つ分: 名前と、いまどの音か。聞く・選ぶ・初めの音に戻す。 */
function SoundRow({
  name,
  detail,
  custom,
  playing,
  busy,
  disabled,
  failure,
  onListen,
  onChoose,
  onReset,
}: {
  name: string;
  detail: string;
  /** 管理者が入れた音になっている。 */
  custom: boolean;
  playing: boolean;
  busy: boolean;
  disabled: boolean;
  failure: string | undefined;
  onListen: () => void;
  onChoose: () => void;
  onReset: () => void;
}) {
  const headingId = useId();
  return (
    <li className="flex flex-col gap-2.5 rounded-md bg-well p-3" aria-labelledby={headingId}>
      <div className="flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 id={headingId} className="font-display font-extrabold">
            {name}
          </h3>
          <span
            className={cx(
              "rounded-full px-2.5 py-0.5 text-sm font-bold",
              custom ? "bg-frame text-on-frame" : "bg-surface text-ink-soft",
            )}
          >
            {custom ? "入れた音" : "初めの音"}
          </span>
        </div>
        <p className="text-sm leading-snug text-ink-soft">{detail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="quiet"
          className="gap-1.5 px-4!"
          aria-label={playing ? `「${name}」を止める` : `「${name}」を聞く`}
          disabled={disabled}
          onClick={onListen}
        >
          {playing ? (
            <StopIcon className="size-5 shrink-0" />
          ) : (
            <PlayIcon className="size-5 shrink-0" />
          )}
          {playing ? "止める" : "聞く"}
        </Button>
        <Button
          className="px-5!"
          aria-label={`「${name}」の音を選ぶ`}
          busy={busy}
          disabled={disabled && !busy}
          onClick={onChoose}
        >
          {custom ? "ほかの音にする" : "音を選ぶ"}
        </Button>
        {custom && (
          <Button
            variant="quiet"
            className="px-4!"
            aria-label={`「${name}」を初めの音に戻す`}
            disabled={disabled}
            onClick={onReset}
          >
            初めの音に戻す
          </Button>
        )}
      </div>
      {failure && <Notice tone="danger">{failure}</Notice>}
    </li>
  );
}
