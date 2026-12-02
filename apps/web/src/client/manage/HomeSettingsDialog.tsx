import {
  type Home,
  type HomeAssistantStatus,
  NEWS_SOURCES,
  type NewsSourceId,
  type UpdateHomeSettingsRequest,
} from "@comu/shared";
import { type FormEvent, useState } from "react";
import { errorMessage } from "../../messages";
import { useUpdateHomeSettings, useWeatherSources } from "../../queries";
import { Button } from "../../ui/Button";
import { CheckChips } from "../../ui/CheckChips";
import { Dialog, DialogActions, DialogLead } from "../../ui/Dialog";
import { SelectField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { Notice } from "../../ui/Notice";
import { Picture } from "../../ui/Picture";
import { useToast } from "../../ui/Toast";

/** 欄の値（選んでいない）。 */
const NONE = "none";

/** Home Assistant とつながっていない時に、天気の欄の下に出す言葉。 */
const STATUS_TEXT: Record<Exclude<HomeAssistantStatus, "connected">, string> = {
  unconfigured:
    "comu は、まだ Home Assistant につながっていません。comu の設定に、Home Assistant の URL とトークンを入れると、天気を選べます。",
  connecting: "Home Assistant につないでいます…",
  auth_failed:
    "Home Assistant が、comu のトークンを断りました。Home Assistant で作ったトークンを、comu の設定に入れ直してください。",
  unreachable: "Home Assistant に届きません。Home Assistant が動いているかを確かめてください。",
};

const sameSet = (a: ReadonlySet<string>, b: readonly string[]) =>
  a.size === b.length && b.every((item) => a.has(item));

/**
 * ホームに出す物を選ぶ（管理者だけ）: 天気予報の出どころ（Home Assistant にある天気）・ニュースの分野。
 * 選ぶまでは、comu は、何も取りに行かない。天気の連携そのもの（Met.no など）は、Home Assistant の画面で足す。
 * 地震の知らせは、別の画面（`QuakeSettingsDialog`）。
 */
export function HomeSettingsDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const toast = useToast();
  const update = useUpdateHomeSettings();
  const { settings } = home;
  const savedSource = settings.weatherSource ?? null;
  const [source, setSource] = useState<string | null>(savedSource);
  const sources = useWeatherSources();
  const listed = sources.data?.sources ?? [];
  const status = sources.data?.homeAssistant;
  // 選んである出どころが、HA の一覧に無い時（消された・まだ一覧が届いていない）も、選んだまま見せる
  const unlisted = source !== null && !listed.some((candidate) => candidate.id === source);
  const [topics, setTopics] = useState<Set<NewsSourceId>>(
    () => new Set(NEWS_SOURCES.map((s) => s.id).filter((id) => settings.newsTopics.includes(id))),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // 変えたものだけを送る
    const changes: UpdateHomeSettingsRequest = {
      weatherSource: source === savedSource ? undefined : source,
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
          天気は Home Assistant から、ニュースは Google
          ニュースから取って来ます。選ばなければ、何も取りに行きません。
        </DialogLead>

        <FieldGroup legend="天気予報">
          <SelectField
            label="天気の出どころ"
            hint="Home Assistant にある天気から選びます。"
            value={source ?? NONE}
            onChange={(event) => setSource(event.target.value === NONE ? null : event.target.value)}
            className="bg-surface"
          >
            <option value={NONE}>選ばない（天気予報を出さない）</option>
            {listed.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.available ? candidate.name : `${candidate.name}（いまは使えません）`}
              </option>
            ))}
            {unlisted && <option value={source}>{source}</option>}
          </SelectField>
          {sources.isError ? (
            <Notice>{errorMessage(sources.error)}</Notice>
          ) : status !== undefined && status !== "connected" ? (
            <Notice>{STATUS_TEXT[status]}</Notice>
          ) : status === "connected" && listed.length === 0 ? (
            <Notice>
              Home Assistant に、天気がありません。Home Assistant の画面で、天気の連携（Met.no
              など）を足してください。
            </Notice>
          ) : status === "connected" && unlisted ? (
            <Notice>
              選んである天気（{source}）が、Home Assistant
              に見当たりません。ほかの天気を選んでください。
            </Notice>
          ) : null}
        </FieldGroup>

        <FieldGroup legend="ニュース">
          <CheckChips
            label="ニュースの分野"
            hint="選んだ分野の見出しを、Google ニュースから取って、順に出します。1 つも選ばなければ、ニュースは出しません。"
            choices={NEWS_SOURCES}
            value={topics}
            onChange={setTopics}
          />
        </FieldGroup>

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
