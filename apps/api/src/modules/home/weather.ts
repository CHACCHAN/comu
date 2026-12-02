// 天気予報。Home Assistant（HA）の天気（weather.*）から取り、画面に渡す形（`Weather`）に直す。
// - 尋ねるのは、管理者が出どころを選んでから（選ぶまでは、HA にも尋ねない）
// - 画面がいくつ開いていても、HA へは、時々しか尋ねない（答えを覚えておく）。取れない時は、少し前の答えを出す
// - 天気の種類は、HA の言葉（sunny・rainy など）を、WMO の番号に直して渡す（画面は、番号から、言葉と絵を決める）
import type { Weather, WeatherSourcesResponse } from "@comu/shared";
import { createKeeper, type KeepTimes } from "./keep";
import type { HomePorts, SourceForecast, SourceForecastEntry } from "./ports";

const MINUTE = 60_000;
const TIMES: KeepTimes = {
  freshMs: 15 * MINUTE,
  staleMs: 3 * 60 * MINUTE,
  retryAfterMs: MINUTE,
};
/** 出す日数（きょうから）。 */
const FORECAST_DAYS = 4;
/** HA の時計が分からない時に、日付を数える時計。 */
const DEFAULT_TIME_ZONE = "Asia/Tokyo";
/** 日の出・日の入りが分からない時の、昼の時間（時計の字。この間を、昼とする）。 */
const DAYTIME = { from: "06:00", to: "18:00" } as const;

/**
 * HA の天気の言葉（https://www.home-assistant.io/integrations/weather/ の condition）を、WMO の番号にする。
 * 画面（`apps/web/src/screens/home/weather.ts`）が知っている番号だけを使う。
 * 風だけを言う言葉（windy）は、空の様子が分からないので、近い物にする。知らない言葉は -1（画面は「—」を出す）。
 */
const CODES: Record<string, number> = {
  sunny: 0,
  "clear-night": 0,
  partlycloudy: 2,
  cloudy: 3,
  fog: 45,
  rainy: 63,
  pouring: 65,
  snowy: 73,
  "snowy-rainy": 68,
  hail: 77,
  lightning: 95,
  "lightning-rainy": 95,
  windy: 2,
  "windy-variant": 3,
};

export function weatherCodeOf(condition: string | null): number {
  return CODES[condition ?? ""] ?? -1;
}

type Local = { date: string; clock: string };

/** その時を、`timeZone` の時計で読む（日付 `2026-12-02` と、時刻 `06:30`）。 */
function localOf(instant: string | number, timeZone: string): Local | null {
  const when = new Date(instant);
  if (Number.isNaN(when.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(when);
  const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    clock: `${part("hour")}:${part("minute")}`,
  };
}

/** 使える時計の名前か（HA の答えが、おかしくても落ちないように）。 */
function timeZoneOf(name: string | null): string {
  if (name === null) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: name });
    return name;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

type Day = Weather["days"][number];

/** 日ごとの予報が無い天気のために、時間ごとの予報から、日ごとを作る（いちばん高い・低い気温と、昼に近い時の天気）。 */
function daysFromHours(hourly: SourceForecastEntry[], timeZone: string): Day[] {
  const byDate = new Map<string, { local: Local; entry: SourceForecastEntry }[]>();
  for (const entry of hourly) {
    const local = localOf(entry.datetime, timeZone);
    if (local === null || entry.temperature === null) continue;
    byDate.set(local.date, [...(byDate.get(local.date) ?? []), { local, entry }]);
  }
  return [...byDate.entries()].map(([date, hours]) => {
    const temperatures = hours.map(({ entry }) => entry.temperature as number);
    const chances = hours.flatMap(({ entry }) =>
      entry.precipitationProbability === null ? [] : [entry.precipitationProbability],
    );
    const fromNoon = (clock: string) => Math.abs(Number(clock.slice(0, 2)) - 12);
    const noon = hours.reduce((best, hour) =>
      fromNoon(hour.local.clock) < fromNoon(best.local.clock) ? hour : best,
    );
    return {
      date,
      code: weatherCodeOf(noon.entry.condition),
      max: Math.max(...temperatures),
      min: Math.min(...temperatures),
      rainChance: chances.length > 0 ? Math.max(...chances) : null,
      sunrise: null,
      sunset: null,
    };
  });
}

/**
 * HA の予報を、画面に渡す形にする。日付と時刻は、HA の時計で数える（時差は付けない）。
 * 出せる日が 1 つも無い時は、Error（予報の無い天気は、出さない）。
 */
export function toWeather(forecast: SourceForecast, now: number): Weather {
  const timeZone = timeZoneOf(forecast.timeZone);
  const today = localOf(now, timeZone)?.date ?? "";
  const sunrise = localOf(forecast.sun?.nextRising ?? "", timeZone)?.clock ?? null;
  const sunset = localOf(forecast.sun?.nextSetting ?? "", timeZone)?.clock ?? null;
  const daytime =
    sunrise !== null && sunset !== null && sunrise < sunset
      ? { from: sunrise, to: sunset }
      : DAYTIME;

  const daily: Day[] = forecast.daily.flatMap((entry) => {
    const local = localOf(entry.datetime, timeZone);
    if (local === null || entry.temperature === null) return [];
    return [
      {
        date: local.date,
        code: weatherCodeOf(entry.condition),
        max: entry.temperature,
        min: entry.templow ?? entry.temperature,
        rainChance: entry.precipitationProbability,
        sunrise: null,
        sunset: null,
      },
    ];
  });
  const seen = new Set<string>();
  const days = (daily.length > 0 ? daily : daysFromHours(forecast.hourly, timeZone))
    .filter((day) => {
      if (day.date < today || seen.has(day.date)) return false;
      seen.add(day.date);
      return true;
    })
    .slice(0, FORECAST_DAYS)
    // 日の出・日の入りは、きょうの分だけ（HA の sun.sun は、次の 1 回だけを言う。1 日でずれるのは、1〜2 分）
    .map((day) => (day.date === today ? { ...day, sunrise, sunset } : day));
  if (days.length === 0) throw new Error("予報が空");

  const hours = forecast.hourly.flatMap((entry) => {
    const local = localOf(entry.datetime, timeZone);
    if (local === null || entry.temperature === null || !local.clock.endsWith(":00")) return [];
    if (!seen.has(local.date)) return [];
    return [
      {
        time: `${local.date}T${local.clock}`,
        temperature: entry.temperature,
        code: weatherCodeOf(entry.condition),
        isDay:
          entry.condition !== "clear-night" &&
          local.clock >= daytime.from &&
          local.clock < daytime.to,
        rainChance: entry.precipitationProbability,
        rain: entry.precipitation,
        wind: entry.windSpeed,
      },
    ];
  });

  const nowClock = localOf(now, timeZone)?.clock ?? "12:00";
  const temperature = forecast.current.temperature ?? hours[0]?.temperature ?? days[0]?.max;
  if (temperature === undefined) throw new Error("いまの気温が無い");
  return {
    placeName: forecast.name,
    current: {
      temperature,
      code: weatherCodeOf(forecast.current.condition),
      isDay:
        forecast.current.condition !== "clear-night" &&
        (forecast.sun?.aboveHorizon ?? (nowClock >= daytime.from && nowClock < daytime.to)),
    },
    days,
    hours,
    fetchedAt: new Date(now).toISOString(),
  };
}

export type HomeWeather = {
  /** HA にある天気の一覧と、HA とのつながり（管理者が、出どころを選ぶ時に見る）。 */
  sources: () => WeatherSourcesResponse;
  /** その出どころ（HA の weather.* のエンティティ）の天気予報。取れなければ null。 */
  forecast: (source: string) => Promise<Weather | null>;
};

/** 天気予報の口を作る。`now` は、試験で代える。同じ物を同時に頼まれても、HA へ尋ねるのは 1 度だけ。 */
export function createWeather(ports: HomePorts, options: { now?: () => number } = {}): HomeWeather {
  const now = options.now ?? Date.now;
  const cached = createKeeper(now);
  return {
    sources: () => ({
      homeAssistant: ports.homeAssistant.status,
      sources: ports.homeAssistant
        .weatherSources()
        .map(({ entityId, name, available }) => ({ id: entityId, name, available })),
    }),
    forecast: (source) =>
      cached(`weather:${source}`, TIMES, async () =>
        toWeather(await ports.homeAssistant.weatherForecast(source), now()),
      ),
  };
}
