import { expect, test } from "bun:test";
import { createOutside } from "./outside";

const FORECAST = {
  current: { temperature_2m: 15.2, weather_code: 1, is_day: 0 },
  daily: {
    time: ["2026-11-28", "2026-11-29"],
    weather_code: [63, 0],
    temperature_2m_max: [18.3, 13.3],
    temperature_2m_min: [7.6, 7.1],
    precipitation_probability_max: [100, null],
    sunrise: ["2026-11-28T06:29", "2026-11-29T06:30"],
    sunset: ["2026-11-28T16:28", null],
  },
  hourly: {
    time: ["2026-11-28T00:00", "2026-11-28T01:00", "2026-11-28T02:00", "壊れた時刻"],
    temperature_2m: [9.4, null, 8.1, 7],
    weather_code: [0, 1, 61, 3],
    is_day: [0, 0, 1, 1],
    precipitation_probability: [10, 20, null, 30],
    precipitation: [0, 0, 1.2, 0],
    wind_speed_10m: [1.5, 2, 3.25, 4],
  },
};

/** 家の外の代わり。尋ねられた URL を覚え、決めた返事を返す。 */
function fakeOutside(reply: (url: string) => Response | Promise<Response>) {
  const asked: string[] = [];
  let time = Date.parse("2026-11-28T12:00:00Z");
  const outside = createOutside({
    fetch: async (url) => {
      asked.push(url);
      return reply(url);
    },
    now: () => time,
    newsGapMs: 0,
  });
  return {
    outside,
    asked,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

test("天気予報: 選んだ場所の緯度・経度だけを送り、画面に渡す形にして返す", async () => {
  const { outside, asked } = fakeOutside(() => Response.json(FORECAST));
  expect(await outside.weather("chiba")).toEqual({
    placeName: "千葉",
    current: { temperature: 15.2, code: 1, isDay: false },
    days: [
      {
        date: "2026-11-28",
        code: 63,
        max: 18.3,
        min: 7.6,
        rainChance: 100,
        sunrise: "06:29",
        sunset: "16:28",
      },
      {
        date: "2026-11-29",
        code: 0,
        max: 13.3,
        min: 7.1,
        rainChance: null,
        sunrise: "06:30",
        sunset: null,
      },
    ],
    // 時間ごと。気温の無い時間・時刻の壊れた時間は、飛ばす
    hours: [
      {
        time: "2026-11-28T00:00",
        temperature: 9.4,
        code: 0,
        isDay: false,
        rainChance: 10,
        rain: 0,
        wind: 1.5,
      },
      {
        time: "2026-11-28T02:00",
        temperature: 8.1,
        code: 61,
        isDay: true,
        rainChance: null,
        rain: 1.2,
        wind: 3.25,
      },
    ],
    fetchedAt: "2026-11-28T12:00:00.000Z",
  });
  expect(new URL(asked[0] ?? "").searchParams.get("wind_speed_unit")).toBe("ms");
  const url = new URL(asked[0] ?? "");
  expect(url.origin).toBe("https://api.open-meteo.com");
  expect(url.searchParams.get("latitude")).toBe("35.61");
  expect(url.searchParams.get("longitude")).toBe("140.12");
});

test("答えは覚えておき、しばらくは、外へ尋ね直さない。同時に頼まれても、尋ねるのは 1 度", async () => {
  const { outside, asked, advance } = fakeOutside(() => Response.json(FORECAST));
  await Promise.all([outside.weather("tokyo"), outside.weather("tokyo")]);
  expect(asked).toHaveLength(1);
  advance(14 * 60_000);
  await outside.weather("tokyo");
  expect(asked).toHaveLength(1);
  advance(2 * 60_000);
  await outside.weather("tokyo");
  expect(asked).toHaveLength(2);
  // 場所が違えば、別に尋ねる
  await outside.weather("osaka");
  expect(asked).toHaveLength(3);
});

test("取れない時は、少し前の答えで代える。古すぎる答えは出さない。続けては尋ねない", async () => {
  let ok = true;
  const { outside, asked, advance } = fakeOutside(() =>
    ok ? Response.json(FORECAST) : new Response("止まっています", { status: 503 }),
  );
  const first = await outside.weather("tokyo");
  ok = false;
  advance(20 * 60_000);
  expect(await outside.weather("tokyo")).toEqual(first);
  expect(asked).toHaveLength(2);
  // すぐには、尋ね直さない
  advance(30_000);
  expect(await outside.weather("tokyo")).toEqual(first);
  expect(asked).toHaveLength(2);
  advance(4 * 60 * 60_000);
  expect(await outside.weather("tokyo")).toBeNull();
});

test("初めから取れない・形の違う返事は、null", async () => {
  expect(
    await fakeOutside(() => Response.json({ error: true })).outside.weather("tokyo"),
  ).toBeNull();
  expect(
    await fakeOutside(() => {
      throw new Error("届かない");
    }).outside.weather("tokyo"),
  ).toBeNull();
});

const feed = (...titles: string[]) =>
  new Response(
    `<rss><channel>${titles
      .map((title) => `<item><title>${title} - まる新聞</title><source>まる新聞</source></item>`)
      .join("")}</channel></rss>`,
  );

test("ニュース: 選んだ分野の一覧を、Google ニュースから取り、分野を順に混ぜて並べる", async () => {
  const { outside, asked } = fakeOutside((url) =>
    url.includes("SPORTS") ? feed("試合 1", "試合 2", "同じ見出し") : feed("主な 1", "同じ見出し"),
  );
  expect(await outside.news(["google-top", "google-sports"])).toEqual({
    sourceName: "Google ニュース",
    items: [
      {
        title: "主な 1",
        topic: "主なニュース",
        source: "まる新聞",
        publishedAt: null,
        related: [],
      },
      { title: "試合 1", topic: "スポーツ", source: "まる新聞", publishedAt: null, related: [] },
      {
        title: "同じ見出し",
        topic: "主なニュース",
        source: "まる新聞",
        publishedAt: null,
        related: [],
      },
      { title: "試合 2", topic: "スポーツ", source: "まる新聞", publishedAt: null, related: [] },
    ],
    fetchedAt: "2026-11-28T12:00:00.000Z",
  });
  expect(asked).toEqual([
    "https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja",
    "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=ja&gl=JP&ceid=JP:ja",
  ]);
  // 覚えている分野は、尋ね直さない。足した分野だけを尋ねる
  await outside.news(["google-sports", "google-world"]);
  expect(asked).toHaveLength(3);
});

test("ニュース: 取れない分野があっても、取れた分野を出す。1 つも取れなければ null", async () => {
  const { outside } = fakeOutside((url) =>
    url.includes("WORLD") ? new Response("止まっています", { status: 429 }) : feed("主な 1"),
  );
  expect((await outside.news(["google-world", "google-top"]))?.items).toEqual([
    { title: "主な 1", topic: "主なニュース", source: "まる新聞", publishedAt: null, related: [] },
  ]);
  expect(await outside.news(["google-world"])).toBeNull();
  expect(
    await fakeOutside(() => new Response("<html></html>")).outside.news(["google-top"]),
  ).toBeNull();
});
