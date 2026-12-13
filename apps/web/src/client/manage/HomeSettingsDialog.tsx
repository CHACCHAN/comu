import {
  type Home,
  type HomeAssistantStatus,
  NEWS_SOURCES_MAX,
  type UpdateHomeSettingsRequest,
} from "@comu/shared";
import { type FormEvent, useState } from "react";
import { errorMessage } from "../../messages";
import { useNewsSources, useUpdateHomeSettings, useWeatherSources } from "../../queries";
import { ActionButton } from "../../ui/ActionButton";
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

/** Home Assistant とつながっていない時に、説明の下に 1 つだけ出す言葉（天気とニュースの両方に効く）。 */
const STATUS_TEXT: Record<Exclude<HomeAssistantStatus, "connected">, string> = {
  unconfigured:
    "comu は、まだ Home Assistant につながっていません。comu の設定に、Home Assistant の URL とトークンを入れると、天気とニュースを選べます。",
  connecting: "Home Assistant につないでいます…",
  auth_failed:
    "Home Assistant が、comu のトークンを断りました。Home Assistant で作ったトークンを、comu の設定に入れ直してください。",
  unreachable: "Home Assistant に届きません。Home Assistant が動いているかを確かめてください。",
};

/** 同じ物を、同じ順に選んでいるか（ニュースは、選んだ順に混ぜて出す）。 */
const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

/**
 * キオスクのホームに出す物を選ぶ（管理者だけ）: 天気予報の出どころ（Home Assistant にある天気）と、ニュースのフィード
 * （Home Assistant の feedreader）。選ぶまでは、comu は、天気を尋ねず、ニュースを出さない。
 * 天気の連携（Met.no など）とフィードそのものは、Home Assistant の画面で足す。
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
  // 選んである出どころが、HA の一覧に無い時（消された・まだ一覧が届いていない）も、選んだまま見せる
  const unlisted = source !== null && !listed.some((candidate) => candidate.id === source);
  const [feeds, setFeeds] = useState<string[]>(settings.newsSources);
  const newsSources = useNewsSources();
  const listedFeeds = newsSources.data?.sources ?? [];
  // 選んであったフィードが、HA の一覧に無い時（消された・まだ一覧が届いていない）も、札を残す（外せるように）
  const unlistedFeeds = [...new Set([...settings.newsSources, ...feeds])].filter(
    (id) => !listedFeeds.some((feed) => feed.id === id),
  );
  const missingFeeds = unlistedFeeds.filter((id) => feeds.includes(id));
  const feedChoices = [
    ...listedFeeds.map((feed) => ({
      id: feed.id,
      name: feed.available ? feed.name : `${feed.name}（いまは使えません）`,
    })),
    ...unlistedFeeds.map((id) => ({ id, name: id })),
  ];
  const tooMany = feeds.length > NEWS_SOURCES_MAX;
  // HA とのつながりは、天気の一覧から（届かなければ、ニュースの一覧から）
  const status = sources.data?.homeAssistant ?? newsSources.data?.homeAssistant;
  const listError = sources.error ?? newsSources.error;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (tooMany) return;
    // 変えたものだけを送る
    const changes: UpdateHomeSettingsRequest = {
      weatherSource: source === savedSource ? undefined : source,
      newsSources: sameList(feeds, settings.newsSources) ? undefined : feeds,
    };
    if (Object.values(changes).every((value) => value === undefined)) {
      onClose();
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        toast("キオスクのホームに出す物を保存しました");
        onClose();
      },
    });
  };

  return (
    <Dialog title="キオスクの天気・ニュース" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <DialogLead picture={<Picture kind="sky" className="h-12 w-auto" />}>
          天気とニュースは、Home Assistant から取って来ます。選ばなければ、出しません。
        </DialogLead>
        {listError ? (
          <Notice>{errorMessage(listError)}</Notice>
        ) : status !== undefined && status !== "connected" ? (
          <Notice>{STATUS_TEXT[status]}</Notice>
        ) : null}

        <FieldGroup
          legend="天気予報"
          after={
            sources.data?.homeAssistant === "connected" && listed.length === 0 ? (
              <Notice>
                Home Assistant に、天気がありません。Home Assistant の画面で、天気の連携（Met.no
                など）を足してください。
              </Notice>
            ) : sources.data?.homeAssistant === "connected" && unlisted ? (
              <Notice>
                選んである天気（{source}）が、Home Assistant
                に見当たりません。ほかの天気を選んでください。
              </Notice>
            ) : null
          }
        >
          <SelectField
            label="天気の出どころ"
            hint="Home Assistant にある天気から選びます。"
            value={source ?? NONE}
            onChange={(event) => setSource(event.target.value === NONE ? null : event.target.value)}
          >
            <option value={NONE}>選ばない（天気予報を出さない）</option>
            {listed.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.available ? candidate.name : `${candidate.name}（いまは使えません）`}
              </option>
            ))}
            {unlisted && <option value={source}>{source}</option>}
          </SelectField>
        </FieldGroup>

        <FieldGroup
          legend="ニュース"
          after={
            tooMany ? (
              <Notice tone="danger">フィードは、{NEWS_SOURCES_MAX} まで選べます。</Notice>
            ) : newsSources.data?.homeAssistant === "connected" && listedFeeds.length === 0 ? (
              <Notice>
                Home Assistant に、ニュースのフィードがありません。Home Assistant
                の画面で、フィードの連携（Feedreader）を足してください。
              </Notice>
            ) : newsSources.data?.homeAssistant === "connected" && missingFeeds.length > 0 ? (
              <Notice>
                選んであるフィード（{missingFeeds.join("・")}）が、Home Assistant
                に見当たりません。外してください。
              </Notice>
            ) : null
          }
        >
          <CheckChips
            label="ニュースのフィード"
            hint="Home Assistant にあるフィードから選びます。選んだフィードの見出しを、順に出します。"
            choices={feedChoices}
            value={new Set(feeds)}
            // 選んだ順を残す（外した物は抜き、足した物は後ろへ）
            onChange={(next) =>
              setFeeds([
                ...feeds.filter((id) => next.has(id)),
                ...[...next].filter((id) => !feeds.includes(id)),
              ])
            }
          />
        </FieldGroup>

        {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
        <DialogActions>
          <ActionButton type="submit" busy={update.isPending} failed={update.isError}>
            保存する
          </ActionButton>
          <Button onClick={onClose}>やめる</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
