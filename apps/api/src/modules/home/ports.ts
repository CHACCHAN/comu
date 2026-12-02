// home が、ほかのモジュールに頼むこと。home はほかのモジュールを import しないので、
// 中身は app.ts が渡す（Home Assistant とのつながりは homeassistant）。
// 家の外の物（天気予報）は、全部、Home Assistant（HA）を通して取る（利用者が決めた。2026-12-01）。
import type { HomeAssistantStatus } from "@comu/shared";

/** HA にある天気（weather.* のエンティティ）。 */
export type SourceWeather = {
  entityId: string;
  name: string;
  /** HA で、いま使えるか */
  available: boolean;
};

/** 予報の 1 つ（日ごとの 1 日か、時間ごとの 1 時間）。HA が出さない物は null。単位は ℃・mm・m/秒。 */
export type SourceForecastEntry = {
  /** その予報の時（ISO。時差つき） */
  datetime: string;
  /** HA の天気の言葉（sunny・rainy など） */
  condition: string | null;
  /** 気温（日ごとの予報では、いちばん高い気温） */
  temperature: number | null;
  /** いちばん低い気温（日ごとの予報だけ） */
  templow: number | null;
  precipitationProbability: number | null;
  precipitation: number | null;
  windSpeed: number | null;
};

/** HA の天気の、いまの様子と予報。 */
export type SourceForecast = {
  name: string;
  /** HA の時計（IANA の名前）。分からなければ null */
  timeZone: string | null;
  current: { condition: string; temperature: number | null };
  daily: SourceForecastEntry[];
  hourly: SourceForecastEntry[];
  /** 日の出・日の入り（HA の sun.sun）。HA に無ければ null */
  sun: { aboveHorizon: boolean; nextRising: string | null; nextSetting: string | null } | null;
};

export type HomePorts = {
  homeAssistant: {
    /** api と HA のつながり */
    readonly status: HomeAssistantStatus;
    /** HA にある天気（つながっていない間は、最後に知っていた物） */
    weatherSources(): SourceWeather[];
    /** その天気の、いまの様子と予報。出せない時は、Error で断る */
    weatherForecast(entityId: string): Promise<SourceForecast>;
  };
};
