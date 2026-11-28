// 家の外のサービスに尋ねる所（天気予報・ニュースの見出し）。comu の中で、家の外へ出るのは、ここだけ。
// - 尋ねるのは、管理者が場所・出どころを選んでから（選ぶまでは、どこにも尋ねない）
// - 送るのは、選んだ場所の緯度・経度（都道府県庁のある市）だけ。家や人の事は、何も送らない
// - 画面がいくつ開いていても、外へは、時々しか尋ねない（答えを覚えておく）。取れない時は、少し前の答えを出す
import {
  NEWS_SOURCES,
  type News,
  type NewsSourceId,
  WEATHER_PLACES,
  type Weather,
  type WeatherPlaceId,
} from "@comu/shared";
import { z } from "zod";
import { parseFeed } from "./rss";

/** 天気予報の出どころ（Open-Meteo。鍵は要らない）。 */
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

/** ニュースの一覧（Google ニュースの RSS。鍵は要らない）。日本語・日本の版。 */
const NEWS_BASE = "https://news.google.com/rss";
const NEWS_EDITION = "hl=ja&gl=JP&ceid=JP:ja";
const NEWS_TOPICS: Record<NewsSourceId, string | null> = {
  "google-top": null,
  "google-nation": "NATION",
  "google-world": "WORLD",
  "google-business": "BUSINESS",
  "google-technology": "TECHNOLOGY",
  "google-entertainment": "ENTERTAINMENT",
  "google-sports": "SPORTS",
  "google-science": "SCIENCE",
  "google-health": "HEALTH",
};

function newsUrl(source: NewsSourceId): string {
  const topic = NEWS_TOPICS[source];
  const path = topic === null ? "" : `/headlines/section/topic/${topic}`;
  return `${NEWS_BASE}${path}?${NEWS_EDITION}`;
}

const MINUTE = 60_000;
/** 覚えた答えを、そのまま出す長さ。 */
const FRESH_MS = { weather: 15 * MINUTE, news: 10 * MINUTE } as const;
/** 取れなかった時に、前の答えで代える長さ。これより古い答えは、出さない。 */
const STALE_MS = { weather: 3 * 60 * MINUTE, news: 3 * 60 * MINUTE } as const;
/** 取れなかった後、次に尋ねるまで空ける長さ（相手が止まっている時に、何度も尋ねない）。 */
const RETRY_AFTER_MS = MINUTE;
/** 返事を待つ長さ。 */
const TIMEOUT_MS = 6_000;
/** 読む返事の大きさの上限（字）。Google ニュースの一覧は、10 万字ほど。 */
const MAX_BODY = 2_000_000;
/** 出す日数（きょうから）と、見出しの数（1 つの分野から取る数・全部で出す数）。 */
const FORECAST_DAYS = 4;
const HEADLINES = { perTopic: 12, total: 24 } as const;
/** ニュースの一覧を、続けて尋ねる時に空ける長さ（続けて尋ねると、断られる）。 */
const NEWS_GAP_MS = 600;

const forecastSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    weather_code: z.number().int(),
    is_day: z.number(),
  }),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number().int()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
    sunrise: z.array(z.string().nullable()).optional(),
    sunset: z.array(z.string().nullable()).optional(),
  }),
  // 時間ごとの予報（広げた天気予報で出す）。無くても、日ごとの予報は出す
  hourly: z
    .object({
      time: z.array(z.string()),
      temperature_2m: z.array(z.number().nullable()),
      weather_code: z.array(z.number().int().nullable()),
      is_day: z.array(z.number().nullable()).optional(),
      precipitation_probability: z.array(z.number().nullable()).optional(),
      precipitation: z.array(z.number().nullable()).optional(),
      wind_speed_10m: z.array(z.number().nullable()).optional(),
    })
    .optional(),
});

/** `2026-11-29T06:30` の、時刻の所（`06:30`）。形が違えば null。 */
function clockOf(local: string | null | undefined): string | null {
  return /T(\d\d:\d\d)/.exec(local ?? "")?.[1] ?? null;
}

export type OutsideFetch = (url: string, init: RequestInit) => Promise<Response>;

export type Outside = {
  /** その場所の天気予報。取れなければ null。 */
  weather: (place: WeatherPlaceId) => Promise<Weather | null>;
  /** 選んだ分野の見出し（分野を、順に混ぜて並べる）。1 つも取れなければ null。 */
  news: (topics: NewsSourceId[]) => Promise<News | null>;
};

type Kept<T> = { value: T | null; at: number; failedAt: number; loading: Promise<T | null> | null };

/**
 * 家の外に尋ねる口を作る。`fetch`・`now`・`newsGapMs` は、試験で代える。
 * 同じ物を同時に頼まれても、外へ尋ねるのは 1 度だけ。
 */
export function createOutside(
  options: { fetch?: OutsideFetch; now?: () => number; newsGapMs?: number } = {},
): Outside {
  const send = options.fetch ?? ((url, init) => fetch(url, init));
  const now = options.now ?? Date.now;
  const newsGapMs = options.newsGapMs ?? NEWS_GAP_MS;
  /** ニュースの一覧を尋ねる順番（前の人が済んで、少し空けてから、次が尋ねる）。 */
  let newsQueue: Promise<unknown> = Promise.resolve();
  const kept = new Map<string, Kept<unknown>>();

  async function text(url: string): Promise<string> {
    const reply = await send(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "comu (home display)", Accept: "*/*" },
      redirect: "follow",
    });
    if (!reply.ok) throw new Error(`${reply.status}`);
    const body = await reply.text();
    if (body.length > MAX_BODY) throw new Error("返事が大きすぎる");
    return body;
  }

  function cached<T>(kind: "weather" | "news", key: string, load: () => Promise<T>) {
    const id = `${kind}:${key}`;
    const entry = (kept.get(id) ?? { value: null, at: 0, failedAt: 0, loading: null }) as Kept<T>;
    kept.set(id, entry);
    const fallback = () =>
      entry.value !== null && now() - entry.at < STALE_MS[kind] ? entry.value : null;
    if (entry.value !== null && now() - entry.at < FRESH_MS[kind])
      return Promise.resolve(entry.value);
    if (entry.failedAt !== 0 && now() - entry.failedAt < RETRY_AFTER_MS)
      return Promise.resolve(fallback());
    entry.loading ??= load()
      .then((value) => {
        entry.value = value;
        entry.at = now();
        entry.failedAt = 0;
        return value;
      })
      .catch((error: unknown) => {
        // 形の違う返事（zod）は、長い説明になるので、何が起きたかだけを残す
        const why = error instanceof z.ZodError ? "返事の形が違う" : String(error);
        console.warn(`home: ${id} を取れなかった（${why}）`);
        entry.failedAt = now();
        return fallback();
      })
      .finally(() => {
        entry.loading = null;
      });
    return entry.loading;
  }

  return {
    weather: (placeId) =>
      cached("weather", placeId, async (): Promise<Weather> => {
        const place = WEATHER_PLACES.find((candidate) => candidate.id === placeId);
        if (place === undefined) throw new Error("知らない場所");
        const url = new URL(WEATHER_URL);
        url.search = new URLSearchParams({
          latitude: String(place.latitude),
          longitude: String(place.longitude),
          current: "temperature_2m,weather_code,is_day",
          daily:
            "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
          hourly:
            "temperature_2m,weather_code,is_day,precipitation_probability,precipitation,wind_speed_10m",
          wind_speed_unit: "ms",
          timezone: "Asia/Tokyo",
          forecast_days: String(FORECAST_DAYS),
        }).toString();
        const { current, daily, hourly } = forecastSchema.parse(JSON.parse(await text(url.href)));
        const days = daily.time.flatMap((date, index) => {
          const code = daily.weather_code[index];
          const max = daily.temperature_2m_max[index];
          const min = daily.temperature_2m_min[index];
          if (code === undefined || max === undefined || min === undefined) return [];
          const rainChance = daily.precipitation_probability_max?.[index] ?? null;
          const sunrise = clockOf(daily.sunrise?.[index]);
          const sunset = clockOf(daily.sunset?.[index]);
          return [{ date, code, max, min, rainChance, sunrise, sunset }];
        });
        if (days.length === 0) throw new Error("予報が空");
        // 時間ごと。時刻は、日本の時計の「2026-11-29T06:00」のまま渡す（画面は、時差を考えずに読める）
        const hours = (hourly?.time ?? []).flatMap((time, index) => {
          const temperature = hourly?.temperature_2m[index];
          const code = hourly?.weather_code[index];
          if (!/^\d{4}-\d\d-\d\dT\d\d:00$/.test(time)) return [];
          if (temperature === undefined || temperature === null) return [];
          if (code === undefined || code === null) return [];
          return [
            {
              time,
              temperature,
              code,
              isDay: (hourly?.is_day?.[index] ?? 1) !== 0,
              rainChance: hourly?.precipitation_probability?.[index] ?? null,
              rain: hourly?.precipitation?.[index] ?? null,
              wind: hourly?.wind_speed_10m?.[index] ?? null,
            },
          ];
        });
        return {
          placeName: place.name,
          current: {
            temperature: current.temperature_2m,
            code: current.weather_code,
            isDay: current.is_day !== 0,
          },
          days,
          hours,
          fetchedAt: new Date(now()).toISOString(),
        };
      }),

    news: async (topics) => {
      const lists = await Promise.all(
        topics.map((topicId) =>
          cached("news", topicId, async () => {
            const topic = NEWS_SOURCES.find((candidate) => candidate.id === topicId);
            if (topic === undefined) throw new Error("知らない分野");
            // 1 つずつ、間を空けて尋ねる
            const turn = newsQueue.then(() => text(newsUrl(topicId)));
            newsQueue = turn
              .catch(() => {})
              .then(() => new Promise((done) => setTimeout(done, newsGapMs)));
            const items = parseFeed(await turn, HEADLINES.perTopic);
            if (items.length === 0) throw new Error("見出しが無い");
            return { topic: topic.name, items, at: now() };
          }),
        ),
      );
      const got = lists.filter((list) => list !== null);
      if (got.length === 0) return null;
      // 分野を、順に 1 つずつ混ぜる。同じ見出しは、1 度だけ
      const items: News["items"] = [];
      const seen = new Set<string>();
      for (let row = 0; row < HEADLINES.perTopic && items.length < HEADLINES.total; row++) {
        for (const list of got) {
          const item = list.items[row];
          if (item === undefined || seen.has(item.title) || items.length >= HEADLINES.total)
            continue;
          seen.add(item.title);
          items.push({ ...item, topic: list.topic });
        }
      }
      const newest = Math.max(...got.map((list) => list.at));
      return { sourceName: "Google ニュース", items, fetchedAt: new Date(newest).toISOString() };
    },
  };
}
