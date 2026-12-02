import { expect, spyOn, test } from "bun:test";
import { weatherResponseSchema } from "@comu/shared";
import type { HomePorts, SourceForecast, SourceForecastEntry } from "./ports";
import { createWeather, toWeather, weatherCodeOf } from "./weather";

/** 2026-12-02 の 10:18（日本の時計）。 */
const NOW = Date.parse("2026-12-02T01:18:00Z");

function entry(datetime: string, values: Partial<SourceForecastEntry> = {}): SourceForecastEntry {
  return {
    datetime,
    condition: "sunny",
    temperature: 10,
    templow: null,
    precipitationProbability: null,
    precipitation: null,
    windSpeed: null,
    ...values,
  };
}

const FORECAST: SourceForecast = {
  name: "家の天気",
  timeZone: "Asia/Tokyo",
  current: { condition: "partlycloudy", temperature: 11.5 },
  daily: [
    // きのうの分（HA は、時々、過ぎた日も返す）は、出さない
    entry("2026-12-01T03:00:00+00:00", { temperature: 20, templow: 10 }),
    entry("2026-12-02T03:00:00+00:00", {
      condition: "rainy",
      temperature: 14.5,
      templow: 6,
      precipitationProbability: 80,
    }),
    entry("2026-12-03T03:00:00+00:00", { condition: "snowy-rainy", temperature: 9 }),
    entry("2026-12-04T03:00:00+00:00", { condition: "typhoon", temperature: 12, templow: 4 }),
    entry("2026-12-05T03:00:00+00:00", { temperature: 13, templow: 5 }),
    entry("2026-12-06T03:00:00+00:00", { temperature: 99, templow: 99 }),
  ],
  hourly: [
    entry("2026-12-02T01:00:00+00:00", {
      condition: "cloudy",
      temperature: 9.5,
      precipitationProbability: 20,
      precipitation: 0,
      windSpeed: 2,
    }),
    // 夜（日の入りの後）
    entry("2026-12-02T11:00:00+00:00", { condition: "clear-night", temperature: 7 }),
    // あしたの朝（日の出の前）
    entry("2026-12-02T20:00:00+00:00", { condition: "cloudy", temperature: 5 }),
    // 気温の無い時間・ちょうどの時でない時間・出す日より先の時間は、飛ばす
    entry("2026-12-02T12:00:00+00:00", { temperature: null }),
    entry("2026-12-02T12:30:00+00:00"),
    entry("2026-12-09T03:00:00+00:00"),
  ],
  sun: {
    aboveHorizon: true,
    nextRising: "2026-12-02T21:33:00+00:00",
    nextSetting: "2026-12-02T07:28:00+00:00",
  },
};

test("HA の天気の言葉を、WMO の番号にする。知らない言葉は -1", () => {
  expect(
    ["sunny", "clear-night", "partlycloudy", "cloudy", "fog", "rainy", "pouring"].map(
      weatherCodeOf,
    ),
  ).toEqual([0, 0, 2, 3, 45, 63, 65]);
  expect(
    ["snowy", "snowy-rainy", "hail", "lightning", "lightning-rainy", "windy", "windy-variant"].map(
      weatherCodeOf,
    ),
  ).toEqual([73, 68, 77, 95, 95, 2, 3]);
  expect(["exceptional", "unavailable", "", null].map(weatherCodeOf)).toEqual([-1, -1, -1, -1]);
});

test("HA の予報を、画面に渡す形にする。日付と時刻は、HA の時計で数える", () => {
  const weather = toWeather(FORECAST, NOW);
  expect(weather).toEqual({
    placeName: "家の天気",
    current: { temperature: 11.5, code: 2, isDay: true },
    days: [
      // 日の出・日の入りは、きょうの分だけ
      {
        date: "2026-12-02",
        code: 63,
        max: 14.5,
        min: 6,
        rainChance: 80,
        sunrise: "06:33",
        sunset: "16:28",
      },
      // いちばん低い気温が無ければ、気温で代える。HA が出さない降水確率は null
      {
        date: "2026-12-03",
        code: 68,
        max: 9,
        min: 9,
        rainChance: null,
        sunrise: null,
        sunset: null,
      },
      {
        date: "2026-12-04",
        code: -1,
        max: 12,
        min: 4,
        rainChance: null,
        sunrise: null,
        sunset: null,
      },
      {
        date: "2026-12-05",
        code: 0,
        max: 13,
        min: 5,
        rainChance: null,
        sunrise: null,
        sunset: null,
      },
    ],
    hours: [
      {
        time: "2026-12-02T10:00",
        temperature: 9.5,
        code: 3,
        isDay: true,
        rainChance: 20,
        rain: 0,
        wind: 2,
      },
      {
        time: "2026-12-02T20:00",
        temperature: 7,
        code: 0,
        isDay: false,
        rainChance: null,
        rain: null,
        wind: null,
      },
      {
        time: "2026-12-03T05:00",
        temperature: 5,
        code: 3,
        isDay: false,
        rainChance: null,
        rain: null,
        wind: null,
      },
    ],
    fetchedAt: "2026-12-02T01:18:00.000Z",
  });
  // api の約束（`GET /api/home/weather` の返事）の形に合う
  expect(weatherResponseSchema.safeParse({ weather }).success).toBe(true);
});

test("HA の時計が違えば、その時計で数える。時計が分からない・おかしい時は、日本の時計", () => {
  const utc = toWeather({ ...FORECAST, timeZone: "UTC" }, NOW);
  expect(utc.hours?.[0]?.time).toBe("2026-12-02T01:00");
  expect(utc.days[0]).toMatchObject({ date: "2026-12-02", sunrise: "21:33", sunset: "07:28" });
  for (const timeZone of [null, "Mars/Olympus"]) {
    expect(toWeather({ ...FORECAST, timeZone }, NOW).hours?.[0]?.time).toBe("2026-12-02T10:00");
  }
});

test("日の出が分からない時は、6 時から 18 時を昼とする。いまが昼かは、sun.sun が無ければ、時計から", () => {
  const weather = toWeather({ ...FORECAST, sun: null }, NOW);
  expect(weather.days[0]).toMatchObject({ sunrise: null, sunset: null });
  expect(weather.hours?.map((hour) => hour.isDay)).toEqual([true, false, false]);
  expect(weather.current.isDay).toBe(true);
  const night = toWeather({ ...FORECAST, sun: null }, Date.parse("2026-12-02T12:00:00Z"));
  expect(night.current.isDay).toBe(false);
  // sun.sun があれば、それで決める
  const below = { aboveHorizon: false, nextRising: null, nextSetting: null };
  expect(toWeather({ ...FORECAST, sun: below }, NOW).current.isDay).toBe(false);
});

test("日ごとの予報が無い天気は、時間ごとの予報から、日ごとを作る", () => {
  const weather = toWeather(
    {
      ...FORECAST,
      current: { condition: "rainy", temperature: null },
      daily: [],
      hourly: [
        entry("2026-12-02T00:00:00+00:00", { temperature: 8, precipitationProbability: 10 }),
        entry("2026-12-02T03:00:00+00:00", {
          condition: "rainy",
          temperature: 13,
          precipitationProbability: 60,
        }),
        entry("2026-12-02T09:00:00+00:00", { temperature: 6 }),
        entry("2026-12-03T03:00:00+00:00", { condition: "cloudy", temperature: 11 }),
      ],
    },
    NOW,
  );
  expect(weather.days).toEqual([
    {
      date: "2026-12-02",
      code: 63,
      max: 13,
      min: 6,
      rainChance: 60,
      sunrise: "06:33",
      sunset: "16:28",
    },
    {
      date: "2026-12-03",
      code: 3,
      max: 11,
      min: 11,
      rainChance: null,
      sunrise: null,
      sunset: null,
    },
  ]);
  // いまの気温が無ければ、いちばん近い時間の気温
  expect(weather.current).toEqual({ temperature: 8, code: 63, isDay: true });
});

test("出せる日が 1 つも無い予報は、断る", () => {
  expect(() => toWeather({ ...FORECAST, daily: [], hourly: [] }, NOW)).toThrow();
  expect(() =>
    toWeather({ ...FORECAST, daily: [entry("2026-11-30T03:00:00+00:00")], hourly: [] }, NOW),
  ).toThrow();
});

/** Home Assistant の代わり。尋ねられた事を覚える。 */
function fakePorts(reply: (entityId: string) => SourceForecast | Promise<SourceForecast>) {
  const asked: string[] = [];
  let time = NOW;
  const ports: HomePorts = {
    homeAssistant: {
      status: "connected",
      weatherSources: () => [{ entityId: "weather.home", name: "家の天気", available: true }],
      weatherForecast: async (entityId) => {
        asked.push(entityId);
        return reply(entityId);
      },
      newsFeeds: () => [],
      onHeadlines: () => () => {},
    },
  };
  return {
    weather: createWeather(ports, { now: () => time }),
    ports,
    asked,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

test("出どころの一覧: HA の天気と、HA とのつながりを、そのまま渡す", () => {
  const { weather, asked } = fakePorts(() => FORECAST);
  expect(weather.sources()).toEqual({
    homeAssistant: "connected",
    sources: [{ id: "weather.home", name: "家の天気", available: true }],
  });
  expect(asked).toEqual([]);
});

test("答えは覚えておき、しばらくは、HA へ尋ね直さない。同時に頼まれても、尋ねるのは 1 度", async () => {
  const { weather, asked, advance } = fakePorts(() => FORECAST);
  const [first, second] = await Promise.all([
    weather.forecast("weather.home"),
    weather.forecast("weather.home"),
  ]);
  expect(first?.placeName).toBe("家の天気");
  expect(second).toEqual(first);
  expect(asked).toHaveLength(1);
  advance(14 * 60_000);
  await weather.forecast("weather.home");
  expect(asked).toHaveLength(1);
  advance(2 * 60_000);
  await weather.forecast("weather.home");
  expect(asked).toHaveLength(2);
  // 出どころが違えば、別に尋ねる
  await weather.forecast("weather.away");
  expect(asked).toEqual(["weather.home", "weather.home", "weather.away"]);
});

test("取れない時は、少し前の答えで代える。古すぎる答えは出さない。続けては尋ねない", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    let ok = true;
    const { weather, asked, advance } = fakePorts(() => {
      if (!ok) throw new Error("HA につながっていない");
      return FORECAST;
    });
    const first = await weather.forecast("weather.home");
    ok = false;
    advance(20 * 60_000);
    expect(await weather.forecast("weather.home")).toEqual(first);
    expect(asked).toHaveLength(2);
    // すぐには、尋ね直さない
    advance(30_000);
    expect(await weather.forecast("weather.home")).toEqual(first);
    expect(asked).toHaveLength(2);
    advance(4 * 60 * 60_000);
    expect(await weather.forecast("weather.home")).toBeNull();
    // 訳は、ログに残す
    expect(String(warn.mock.calls[0])).toContain("HA につながっていない");
  } finally {
    warn.mockRestore();
  }
});

test("初めから取れない・予報の無い天気は、null", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const down = fakePorts(() => {
      throw new Error("届かない");
    });
    expect(await down.weather.forecast("weather.home")).toBeNull();
    const empty = fakePorts(() => ({ ...FORECAST, daily: [], hourly: [] }));
    expect(await empty.weather.forecast("weather.home")).toBeNull();
  } finally {
    warn.mockRestore();
  }
});
