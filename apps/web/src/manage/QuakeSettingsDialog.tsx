import {
  DEFAULT_QUAKE_ALARM_SOUND,
  type Home,
  QUAKE_ALARM_SOUNDS,
  QUAKE_SCALES,
  type QuakeAlarmChoice,
  type QuakeScope,
  quakeAlarmChoiceSchema,
  quakeScaleWord,
  quakeScopeSchema,
  SOUND_MAX_BYTES,
  type UpdateHomeSettingsRequest,
  WEATHER_PLACES,
} from "@comu/shared";
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { useAlertPreview } from "../alerts/AlertProvider";
import { decodeSound, dropCustomSound, previewAlarm, putCustomSound } from "../calls/sounds";
import { errorMessage } from "../messages";
import { useSaveSound, useSounds, useUpdateHomeSettings } from "../queries";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { SelectField } from "../ui/Field";
import { AlertIcon, PlayIcon, StopIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { useToast } from "../ui/Toast";

/** 欄の値（選んでいない・知らせない）。 */
const NONE = "none";

const placeOf = (id: string | null | undefined) =>
  WEATHER_PLACES.find((place) => place.id === id) ?? null;

/** 都道府県の名前（「千葉」→「千葉県」。`WEATHER_PLACES` は、「県」を付けずに持っている）。 */
function prefName(pref: string): string {
  if (pref === "北海道") return pref;
  if (pref === "東京") return "東京都";
  return pref === "大阪" || pref === "京都" ? `${pref}府` : `${pref}県`;
}

/**
 * 地震の知らせを決める（管理者だけ）: 緊急地震速報を受けるか・どの都道府県の物か・地震情報の震度・速報の音。
 * 天気予報やニュースの設定とは、別の画面（利用者が決めた）。絞る都道府県も、天気予報の場所とは別に持つ。
 * 音は、comu の音か、自分で入れた音（ファイル）から選ぶ。その場で聞いて確かめられる。
 * 地震が来た時の画面（赤い速報の画面・地震情報の帯）も、試しに出して確かめられる。
 * 聞く・試すのは、この画面だけ（家じゅうには、鳴らさない・出さない）。まだ保存していない、選びかけの音でも確かめられる。
 * 音のファイルは、入れた時に、サーバーに置く（家の音と同じ）。それを鳴らすかどうかは、「保存する」で決まる。
 */
export function QuakeSettingsDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const toast = useToast();
  const update = useUpdateHomeSettings();
  const saveSound = useSaveSound();
  const { settings } = home;
  // 都道府県を、まだ別に決めていない間（前の版の設定）は、天気予報の場所の都道府県から始める
  const savedPlace = placeOf(settings.quakePlace ?? settings.weatherPlace)?.id ?? null;
  const savedSound =
    quakeAlarmChoiceSchema.safeParse(settings.quakeAlarmSound).data ?? DEFAULT_QUAKE_ALARM_SOUND;
  const [scope, setScope] = useState<QuakeScope>(
    () => quakeScopeSchema.safeParse(settings.quakeScope).data ?? "off",
  );
  const [placeId, setPlaceId] = useState(savedPlace);
  const [minScale, setMinScale] = useState(settings.quakeInfoMinScale);
  const [sound, setSound] = useState<QuakeAlarmChoice>(savedSound);
  const [placeError, setPlaceError] = useState<string>();
  const alerts = useAlertPreview();
  const place = placeOf(placeId);
  /** 試しに出す知らせに入れる、都道府県の名前（絞っている時だけ）。 */
  const trialLocal = scope === "area" && place !== null ? place.pref : null;

  const hasCustom = (useSounds().data ?? []).some((each) => each.slot === "alarm");
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [soundFailure, setSoundFailure] = useState<string>();

  // 試しに鳴らしている音。ほかの音を鳴らす時・閉じる時に止める
  const [playing, setPlaying] = useState<QuakeAlarmChoice | null>(null);
  const stopPlaying = useRef<(() => void) | null>(null);
  const stop = () => {
    stopPlaying.current?.();
    stopPlaying.current = null;
    setPlaying(null);
  };
  useEffect(() => () => stopPlaying.current?.(), []);
  const listen = (choice: QuakeAlarmChoice) => {
    const wasPlaying = playing === choice;
    stop();
    if (wasPlaying) return;
    setPlaying(choice);
    stopPlaying.current = previewAlarm(choice, () => {
      stopPlaying.current = null;
      setPlaying(null);
    });
  };

  const picked = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 同じファイルを、続けて選び直せるようにする
    event.target.value = "";
    if (file === undefined) return;
    stop();
    setSoundFailure(undefined);
    if (file.size > SOUND_MAX_BYTES) {
      setSoundFailure("この音は大きすぎます。2 MB までの音を選んでください。");
      return;
    }
    setBusy(true);
    try {
      // 送る前に、このブラウザで鳴らせるかを確かめる
      let buffer: AudioBuffer;
      try {
        buffer = await decodeSound(await file.arrayBuffer());
      } catch {
        setSoundFailure("この音は開けませんでした。MP3 か WAV の音を選んでください。");
        return;
      }
      const saved = await saveSound.mutateAsync({ slot: "alarm", file });
      if (saved !== null) putCustomSound(saved, buffer);
      // 入れたら、その音を選んだことにする（鳴らすようになるのは、「保存する」を押してから）
      setSound("custom");
      toast("音のファイルを入れました");
    } catch (error) {
      setSoundFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const removeCustom = async () => {
    stop();
    setSoundFailure(undefined);
    setBusy(true);
    try {
      await saveSound.mutateAsync({ slot: "alarm", file: null });
      dropCustomSound("alarm");
      // 外したら、前に選んでいた comu の音（無ければ、初めの音）に戻す
      if (sound === "custom") {
        setSound(savedSound === "custom" ? DEFAULT_QUAKE_ALARM_SOUND : savedSound);
      }
      toast("入れた音を外しました");
    } catch (error) {
      setSoundFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (scope === "area" && place === null) {
      setPlaceError("都道府県を選んでください。");
      return;
    }
    setPlaceError(undefined);
    if (sound === "custom" && !hasCustom) {
      setSoundFailure("「自分で入れた音」を選ぶ時は、音のファイルを入れてください。");
      return;
    }
    stop();
    // 変えたものだけを送る（都道府県は、絞る時に、ここで選んだ物を、天気予報の場所とは別に覚える）
    const changes: UpdateHomeSettingsRequest = {
      quakeScope: scope === settings.quakeScope ? undefined : scope,
      quakePlace:
        scope !== "area" || placeId === (placeOf(settings.quakePlace)?.id ?? null)
          ? undefined
          : placeId,
      quakeInfoMinScale:
        minScale === settings.quakeInfoMinScale
          ? undefined
          : (minScale as UpdateHomeSettingsRequest["quakeInfoMinScale"]),
      quakeAlarmSound: sound === savedSound ? undefined : sound,
    };
    if (Object.values(changes).every((value) => value === undefined)) {
      onClose();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        toast("地震の知らせを保存しました");
        onClose();
      },
    });
  };

  return (
    // 地震情報の帯は、後ろの画面に出るので、試している間は、この画面を引っ込める
    <Dialog
      title="地震の知らせを決める"
      away={alerts.previewing === "quake"}
      onClose={() => {
        stop();
        onClose();
      }}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <DialogLead picture={<Picture kind="quake" className="h-12 w-auto" />}>
          受けると、強い揺れが予想された時に、家じゅうのタブレットの画面が赤くなって、音が鳴ります。地震の知らせが出るのは、タブレットだけです（スマホやパソコンで開いている画面には、出ません）。受けなければ、家の外には、つなぎません。
        </DialogLead>
        <Notice tone="info">
          地震の知らせは、気象庁の発表を「P2P地震情報」から受けています。届くのが遅れたり、届かなかったりすることがあり、警報としての利用は、勧められていません。スマホやテレビの緊急地震速報の代わりには、しないでください。
        </Notice>

        <fieldset className="flex flex-col gap-4 rounded-md bg-well px-4 py-3">
          <legend className="sr-only">受ける知らせ</legend>
          <SelectField
            label="緊急地震速報"
            value={scope}
            onChange={(event) => {
              setScope(quakeScopeSchema.safeParse(event.target.value).data ?? "off");
              setPlaceError(undefined);
            }}
            className="bg-surface"
          >
            <option value="off">受けない</option>
            <option value="area">選んだ都道府県の物だけ、受ける</option>
            <option value="all">全国の物を、受ける</option>
          </SelectField>
          {scope === "area" && (
            <SelectField
              label="都道府県"
              hint="この都道府県に、強い揺れが予想された時だけ、知らせます。"
              value={placeId ?? NONE}
              error={placeError}
              onChange={(event) => {
                setPlaceId(placeOf(event.target.value)?.id ?? null);
                setPlaceError(undefined);
              }}
              className="bg-surface"
            >
              <option value={NONE}>選んでください</option>
              {WEATHER_PLACES.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {prefName(candidate.pref)}
                </option>
              ))}
            </SelectField>
          )}
          {scope !== "off" && (
            <SelectField
              label="地震情報（起きた地震の震度）"
              hint={
                scope === "area"
                  ? "選んだ都道府県で、この震度より大きく揺れた地震を、タブレットの画面の上に知らせます。"
                  : "全国のどこかで、この震度より大きく揺れた地震を、タブレットの画面の上に知らせます。"
              }
              value={minScale === null ? NONE : String(minScale)}
              onChange={(event) =>
                setMinScale(event.target.value === NONE ? null : Number(event.target.value))
              }
              className="bg-surface"
            >
              <option value={NONE}>知らせない</option>
              {QUAKE_SCALES.map((scale) => (
                <option key={scale} value={scale}>
                  震度 {quakeScaleWord(scale)} から
                </option>
              ))}
            </SelectField>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3 rounded-md bg-well px-4 py-3">
          <legend className="sr-only">緊急地震速報の音</legend>
          <div className="flex flex-col gap-0.5">
            <p aria-hidden="true" className="font-display font-extrabold">
              緊急地震速報の音
            </p>
            <p className="text-sm leading-snug text-ink-soft">
              「聞く」で、本番と同じ音が、この画面だけで、少しの間鳴ります（家じゅうには、鳴りません）。
            </p>
          </div>
          <ul className="flex flex-col gap-2">
            {QUAKE_ALARM_SOUNDS.map((each) => (
              <li key={each.id} className={cx(CHOICE, sound === each.id ? CHOSEN : NOT_CHOSEN)}>
                <div className="flex items-center gap-2">
                  <SoundRadio
                    name={each.name}
                    checked={sound === each.id}
                    onChange={() => {
                      setSound(each.id);
                      setSoundFailure(undefined);
                    }}
                  />
                  <ListenButton
                    name={each.name}
                    playing={playing === each.id}
                    disabled={busy}
                    onClick={() => listen(each.id)}
                  />
                </div>
              </li>
            ))}
            <li className={cx(CHOICE, "gap-2.5", sound === "custom" ? CHOSEN : NOT_CHOSEN)}>
              <div className="flex items-center gap-2">
                <SoundRadio
                  name={CUSTOM_NAME}
                  note={hasCustom ? "ファイルが入っています" : "まだ入っていません"}
                  checked={sound === "custom"}
                  onChange={() => setSound("custom")}
                />
                {hasCustom && (
                  <ListenButton
                    name={CUSTOM_NAME}
                    playing={playing === "custom"}
                    disabled={busy}
                    onClick={() => listen("custom")}
                  />
                )}
              </div>
              <p className="text-sm leading-snug text-ink-soft">
                音のファイル（MP3・WAV など。2 MB
                まで）を入れると、その音を、くり返し鳴らせます。NHK
                のチャイム音など、放送や防災の受信機で使われている報知音は、権利を持つ所への申し込みが要るので、comu
                には入っていません。使ってよい音のファイルを持っている時は、ここから入れられます。
              </p>
              <input
                ref={fileInput}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a"
                aria-label="緊急地震速報の音のファイル"
                tabIndex={-1}
                className="sr-only"
                onChange={picked}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button className="px-5!" busy={busy} onClick={() => fileInput.current?.click()}>
                  {hasCustom ? "ほかのファイルにする" : "音のファイルを入れる"}
                </Button>
                {hasCustom && (
                  <Button variant="quiet" className="px-4!" disabled={busy} onClick={removeCustom}>
                    入れた音を外す
                  </Button>
                )}
              </div>
              {soundFailure && <Notice tone="danger">{soundFailure}</Notice>}
            </li>
          </ul>
        </fieldset>

        <div className="flex flex-col gap-3 rounded-md bg-well px-4 py-3">
          <div className="flex flex-col gap-0.5">
            <h3 className="font-display font-extrabold">地震が来た時の画面を、試しに出す</h3>
            <p className="text-sm leading-snug text-ink-soft">
              この画面だけに、作り物の知らせを出します（家じゅうには、出ません）。タブレットに出る物と同じ画面で、緊急地震速報は、上で選んである音が鳴ります。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              className="gap-1.5 px-5!"
              disabled={busy}
              onClick={() => {
                stop();
                alerts.preview("eew", { sound, local: trialLocal });
              }}
            >
              <AlertIcon className="size-5 shrink-0" />
              緊急地震速報を試す
            </Button>
            <Button
              className="px-5!"
              disabled={busy}
              onClick={() => {
                stop();
                alerts.preview("quake", { sound, local: trialLocal });
              }}
            >
              地震情報を試す
            </Button>
          </div>
        </div>

        {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
        <DialogActions>
          <Button type="submit" variant="primary" busy={update.isPending}>
            保存する
          </Button>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

const CUSTOM_NAME = "自分で入れた音";
const CHOICE = "flex flex-col rounded-md border-[0.12rem] bg-surface py-1.5 pr-2 pl-3";
const CHOSEN = "border-frame";
const NOT_CHOSEN = "border-line";

/** 音を 1 つ選ぶ所（名前を押しても、選べる）。 */
function SoundRadio({
  name,
  note,
  checked,
  onChange,
}: {
  name: string;
  /** 名前の横に添える一言（ファイルがあるか）。 */
  note?: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-touch min-w-0 flex-1 cursor-pointer items-center gap-3">
      <input
        type="radio"
        name="quake-alarm-sound"
        aria-label={name}
        className="size-5 shrink-0 cursor-pointer accent-frame"
        checked={checked}
        onChange={onChange}
      />
      <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
        <span className="font-bold leading-snug">{name}</span>
        {note && <span className="text-sm text-ink-soft">{note}</span>}
      </span>
    </label>
  );
}

/** 音を、試しに聞く・止める。 */
function ListenButton({
  name,
  playing,
  disabled,
  onClick,
}: {
  name: string;
  playing: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="quiet"
      className="shrink-0 gap-1.5 px-4!"
      aria-label={playing ? `「${name}」を止める` : `「${name}」を聞く`}
      disabled={disabled}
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
