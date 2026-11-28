import {
  type Home,
  NEWS_SOURCES,
  type NewsSourceId,
  type UpdateHomeSettingsRequest,
  WEATHER_PLACES,
} from "@comu/shared";
import { type FormEvent, useState } from "react";
import { errorMessage } from "../messages";
import { useUpdateHomeSettings } from "../queries";
import { Button } from "../ui/Button";
import { CheckChips } from "../ui/CheckChips";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { SelectField } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { useToast } from "../ui/Toast";

/** 欄の値（選んでいない）。 */
const NONE = "none";

const placeOf = (id: string | null) => WEATHER_PLACES.find((place) => place.id === id) ?? null;
/** 県庁のある市の名前に、都道府県を添える（「札幌（北海道）」。同じ名前なら、添えない）。 */
const placeLabel = (place: (typeof WEATHER_PLACES)[number]) =>
  place.name === place.pref ? place.name : `${place.name}（${place.pref}）`;

const sameSet = (a: ReadonlySet<string>, b: readonly string[]) =>
  a.size === b.length && b.every((item) => a.has(item));

/**
 * ホームに出す物を選ぶ（管理者だけ）: 家のある所（天気予報）・ニュースの分野。
 * 選ぶまでは、comu は、家の外のサービスに何も尋ねない。選ぶと、ここに書いてある相手にだけ尋ねる。
 * 地震の知らせは、別の画面（`QuakeSettingsDialog`）。
 */
export function HomeSettingsDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const toast = useToast();
  const update = useUpdateHomeSettings();
  const { settings } = home;
  const [placeId, setPlaceId] = useState(placeOf(settings.weatherPlace)?.id ?? null);
  const [topics, setTopics] = useState<Set<NewsSourceId>>(
    () => new Set(NEWS_SOURCES.map((s) => s.id).filter((id) => settings.newsTopics.includes(id))),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // 変えたものだけを送る
    const changes: UpdateHomeSettingsRequest = {
      weatherPlace: placeId === (placeOf(settings.weatherPlace)?.id ?? null) ? undefined : placeId,
      newsTopics: sameSet(topics, settings.newsTopics) ? undefined : [...topics],
    };
    if (Object.values(changes).every((value) => value === undefined)) {
      onClose();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        toast("ホームに出す物を保存しました");
        onClose();
      },
    });
  };

  return (
    <Dialog title="天気・ニュース" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <DialogLead picture={<Picture kind="sky" className="h-12 w-auto" />}>
          選ぶと、comu
          のサーバーが、家の外のサービスから取って来ます。選ばなければ、外には何も尋ねません。
        </DialogLead>

        <fieldset className="flex flex-col gap-4 rounded-md bg-well px-4 py-3">
          <legend className="sr-only">天気予報</legend>
          <SelectField
            label="家のある所（天気予報）"
            hint="近い市を選ぶと、その市の予報を Open-Meteo から取ります。送るのは、その市の場所（緯度・経度）だけです。"
            value={placeId ?? NONE}
            onChange={(event) => setPlaceId(placeOf(event.target.value)?.id ?? null)}
            className="bg-surface"
          >
            <option value={NONE}>選ばない（天気予報を出さない）</option>
            {WEATHER_PLACES.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {placeLabel(candidate)}
              </option>
            ))}
          </SelectField>
        </fieldset>

        <div className="rounded-md bg-well px-4 py-3">
          <CheckChips
            label="ニュースの分野"
            hint="選んだ分野の見出しを、Google ニュースから取って、順に出します。1 つも選ばなければ、ニュースは出しません。"
            choices={NEWS_SOURCES}
            value={topics}
            onChange={setTopics}
          />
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
