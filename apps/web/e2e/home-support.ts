// ホームの画面の試験（home.spec.ts）で使う道具: 家の外のサービスの代わりと、作り物の地震の配信。
import type { Page } from "@playwright/test";
import { ORIGIN, SUPPORT_URL } from "./stack/env";
import { expect } from "./support";

const HOUR_MS = 3_600_000;

/** いまの、日本の時計の時（0〜23）。 */
export const japanHour = () => new Date(Date.now() + 9 * HOUR_MS).getUTCHours();

/**
 * 天気予報の返事（api の `GET /api/home/weather` の形）。きょう（日本の暦）から 4 日分と、その時間ごと。
 * あすは雨（9 時から 15 時まで、1 時間に 1.2 mm）。
 */
export function weatherReply() {
  const days = [
    { code: 1, max: 20.2, min: 11.4, rainChance: 10 },
    { code: 61, max: 16.1, min: 10.8, rainChance: 80 },
    { code: 3, max: 15.3, min: 9.2, rainChance: 30 },
    { code: 0, max: 17.6, min: 8.1, rainChance: 0 },
  ].map((day, index) => ({
    date: new Date(Date.now() + 9 * HOUR_MS + index * 24 * HOUR_MS).toISOString().slice(0, 10),
    ...day,
    sunrise: "06:30",
    sunset: "16:28",
  }));
  const hours = days.flatMap((day, index) =>
    Array.from({ length: 24 }, (_, hour) => ({
      time: `${day.date}T${String(hour).padStart(2, "0")}:00`,
      // 14 時に、いちばん高い
      temperature: day.min + (day.max - day.min) * (1 - Math.abs(hour - 14) / 14),
      code: day.code,
      isDay: hour >= 7 && hour < 17,
      rainChance: day.rainChance,
      rain: index === 1 && hour >= 9 && hour < 15 ? 1.2 : 0,
      wind: 2 + (hour % 5),
    })),
  );
  return {
    weather: {
      placeName: "千葉",
      current: { temperature: 18.4, code: 1, isDay: true },
      days,
      hours,
      fetchedAt: new Date().toISOString(),
    },
  };
}

/** ニュースの返事（api の `GET /api/home/news` の形）。 */
export const NEWS = {
  news: {
    sourceName: "Home Assistant",
    items: [
      {
        title: "駅前の図書館が、あす開館",
        topic: "主なニュース",
        source: "まちの新聞",
        publishedAt: null,
        related: [
          { title: "新しい図書館、あす午前 9 時に開館", source: "ひがし放送" },
          { title: "駅前に図書館 本は 30 万冊", source: null },
        ],
      },
      {
        title: "地元の高校が、全国大会へ",
        topic: "スポーツ",
        source: "スポーツ通信",
        publishedAt: null,
      },
      {
        title: "週末は、広い範囲で晴れ",
        topic: "主なニュース",
        source: null,
        publishedAt: null,
        related: [],
      },
    ],
    fetchedAt: "2026-11-28T03:00:00.000Z",
  },
};

/**
 * 天気予報とニュース（どちらも Home Assistant から）の代わり。画面が api に尋ねた所で、決めた返事を返す
 * （api が HA に尋ねる所は、api の試験が、作り物の HA で確かめている）。返るのは、画面が尋ねた回数。
 * `realNews` にすると、ニュースは api の本物を通す（作り物の HA の `publishFeed` で、見出しを届ける）。
 */
export async function mockOutside(
  page: Page,
  { realNews = false }: { realNews?: boolean } = {},
): Promise<{ weather: number; news: number }> {
  const asked = { weather: 0, news: 0 };
  await page.route("**/api/home/weather", (route) => {
    asked.weather += 1;
    return route.fulfill({ json: weatherReply() });
  });
  await page.route("**/api/home/news", (route) => {
    asked.news += 1;
    return realNews ? route.continue() : route.fulfill({ json: NEWS });
  });
  return asked;
}

/** 作り物の HA の feedreader が、フィードに新しい記事を見つけた事にする（新しい順。api へ知らせが届く）。 */
export async function publishFeed(
  entityId: string,
  entries: Array<{ title: string; summary?: string; source?: string; published?: string }>,
): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/home-assistant/feed`, {
    method: "POST",
    body: JSON.stringify({ entityId, entries }),
  });
  if (!response.ok) throw new Error(`フィードに記事を届けられない: ${await response.text()}`);
}

/** 管理者としてログイン済みのページから、ホームの設定を変える（設定の画面は、home.spec.ts が確かめている）。 */
export async function seedHomeSettings(admin: Page, data: Record<string, unknown>): Promise<void> {
  const response = await admin.request.patch("/api/home/settings", {
    headers: { Origin: ORIGIN },
    data,
  });
  expect(response.status()).toBe(200);
}

/** 作り物の地震の配信に、いまつないでいる口の数（タブレットの画面ごとに 1 つ。api と人の画面は、つながない）。 */
export async function quakeListeners(): Promise<number> {
  return (await (await fetch(`${SUPPORT_URL}/quake-listeners`)).json()).count;
}

/** タブレットが、作り物の地震の配信に、つないで来るまで待つ（管理者が「受ける」にした後）。`count` は、待つ数。 */
export async function expectQuakeFeedOpen(count = 1): Promise<void> {
  await expect.poll(quakeListeners).toBe(count);
}

/** これからつないで来る口を、`limit` までしか受けない（本物の「同じ IP から 2 本まで」の代わり）。null は、限らない。 */
export async function limitQuakeListeners(limit: number | null): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/quake-limit`, {
    method: "POST",
    body: limit === null ? "" : String(limit),
  });
  if (!response.ok) throw new Error(`地震の配信の数を限れなかった: ${response.status}`);
}

/** 作り物の地震の配信から、知らせを 1 つ流す（P2P地震情報の形）。 */
export async function sendQuake(message: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${SUPPORT_URL}/quake`, {
    method: "POST",
    body: JSON.stringify(message),
  });
  if (!response.ok) throw new Error(`地震の知らせを流せなかった: ${response.status}`);
}

let serial = 0;
/** 試験ごとに違う番号（同じ知らせは 1 度しか出さないので、流すたびに変える）。 */
const nextId = () => `e2e-${Date.now()}-${serial++}`;

/** いまの時刻を、P2P地震情報の形（日本の時刻）にする。 */
function jstNow(): string {
  const jst = new Date(Date.now() + 9 * 3_600_000).toISOString();
  return jst.slice(0, 19).replace("T", " ").replaceAll("-", "/");
}

/** 緊急地震速報（警報）。`areas` は、強い揺れが予想される地域。 */
export function eew(options: {
  eventId: string;
  cancelled?: boolean;
  hypocenter?: string;
  areas?: Array<{ pref: string; name: string; scaleFrom: number; scaleTo: number }>;
}): Record<string, unknown> {
  return {
    _id: nextId(),
    code: 556,
    time: jstNow(),
    cancelled: options.cancelled ?? false,
    issue: { time: jstNow(), eventId: options.eventId, serial: "1" },
    ...(options.cancelled
      ? {}
      : {
          earthquake: { hypocenter: { name: options.hypocenter ?? "千葉県東方沖" } },
          areas: options.areas ?? [],
        }),
  };
}

/** 地震情報（各地の震度）。`points` は、震度を測った所。 */
export function quakeInfo(options: {
  hypocenter: string;
  magnitude: number;
  maxScale: number;
  points: Array<{ pref: string; scale: number }>;
}): Record<string, unknown> {
  return {
    _id: nextId(),
    code: 551,
    time: jstNow(),
    issue: { time: jstNow(), type: "DetailScale" },
    earthquake: {
      time: jstNow(),
      hypocenter: { name: options.hypocenter, magnitude: options.magnitude },
      maxScale: options.maxScale,
      domesticTsunami: "None",
    },
    points: options.points.map((point) => ({ ...point, addr: point.pref, isArea: false })),
  };
}

/** 緊急地震速報の画面（どの画面の上にも、全画面で出る）。 */
export const eewScreen = (page: Page) => page.getByRole("alertdialog", { name: "緊急地震速報" });

/** 鳴らし始めた「その場で作る音」（押した音・知らせの音）を、ページの中で数える。開く前に入れる。 */
export const COUNT_TONES = `
  window.comuTones = 0;
  const startTone = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.comuTones += 1;
    return startTone.apply(this, args);
  };
`;
export const tones = (page: Page) =>
  page.evaluate(() => (window as unknown as { comuTones: number }).comuTones);
export const forgetTones = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { comuTones: number }).comuTones = 0;
  });

export type Heard = { kind: "tone"; wave: string; hz: number } | { kind: "file"; seconds: number };

/** 鳴らし始めた音を、ページの中に書き留める: その場で作る音（波の形と高さ）か、ファイルの音（長さ）か。開く前に入れる。 */
export const HEAR_SOUNDS = `
  window.comuHeard = [];
  const startTone = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.comuHeard.push({ kind: "tone", wave: this.type, hz: Math.round(this.frequency.value) });
    return startTone.apply(this, args);
  };
  const startFile = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const seconds = this.buffer ? Math.round(this.buffer.duration * 10) / 10 : 0;
    window.comuHeard.push({ kind: "file", seconds });
    return startFile.apply(this, args);
  };
`;
export const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { comuHeard: Heard[] }).comuHeard);
export const forgetHeard = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { comuHeard: Heard[] }).comuHeard = [];
  });
