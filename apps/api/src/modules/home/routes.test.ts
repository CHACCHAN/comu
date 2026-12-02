import { beforeEach, expect, test } from "bun:test";
import {
  DEFAULT_HOME_LAYOUT,
  errorResponseSchema,
  HOME_PHOTO_MAX_BYTES,
  HOME_PHOTO_MAX_COUNT,
  type HomeLayout,
  homeResponseSchema,
  type News,
  type NewsSourcesResponse,
  newsResponseSchema,
  newsSourcesResponseSchema,
  type Principal,
  QUAKE_MESSAGE_MAX_BYTES,
  quakeSourceResponseSchema,
  type Weather,
  type WeatherSourcesResponse,
  weatherResponseSchema,
  weatherSourcesResponseSchema,
} from "@comu/shared";
import {
  adminUser,
  appAs,
  devicePrincipal,
  eventsDuring,
  memberUser,
  resetDb,
} from "../../../test/helpers";
import { db } from "../../platform/db";
import type { HomeNews } from "./news";
import { createHomeRoutes } from "./routes";
import type { HomeWeather } from "./weather";

const UNKNOWN_ID = "01900000-0000-7000-8000-0000000000ff";
/** いちばん小さい PNG の頭（中身は、形式を見分ける所までしか見ない）。 */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const WEATHER: Weather = {
  placeName: "千葉",
  current: { temperature: 15, code: 1, isDay: true },
  days: [{ date: "2026-11-28", code: 1, max: 18, min: 7, rainChance: 10 }],
  fetchedAt: "2026-11-28T12:00:00.000Z",
};
const NEWS: News = {
  sourceName: "Home Assistant",
  items: [{ title: "見出し", topic: "主なニュース", source: "まる新聞", publishedAt: null }],
  fetchedAt: "2026-11-28T12:00:00.000Z",
};
const FEEDS: NewsSourcesResponse = {
  homeAssistant: "connected",
  sources: [{ id: "event.top", name: "主なニュース", available: true }],
};

const SOURCES: WeatherSourcesResponse = {
  homeAssistant: "connected",
  sources: [{ id: "weather.home", name: "家の天気", available: true }],
};

/** Home Assistant の天気と、覚えてあるニュースの代わり。尋ねられた事を覚える。 */
let asked: string[] = [];
let weatherUp = true;
let relayed: unknown[] = [];
const weather: HomeWeather = {
  sources: () => SOURCES,
  forecast: async (source) => {
    asked.push(`weather:${source}`);
    return weatherUp ? WEATHER : null;
  },
};
const news: Pick<HomeNews, "read" | "sources"> = {
  sources: () => FEEDS,
  read: async (feeds) => {
    asked.push(`news:${feeds.join("+")}`);
    return NEWS;
  },
};
const routes = createHomeRoutes({
  weather,
  news,
  quake: {
    url: "wss://quake.test/ws",
    relay: async (raw) => {
      relayed.push(raw);
    },
  },
});

beforeEach(async () => {
  await resetDb();
  asked = [];
  weatherUp = true;
  relayed = [];
});

function call(principal: Principal | null, method: string, path: string, body?: unknown) {
  return appAs(principal, routes).request(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
}

function upload(principal: Principal | null, bytes: Uint8Array) {
  return appAs(principal, routes).request("/photos", { method: "POST", body: bytes });
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

async function home(principal: Principal | null = memberUser) {
  const res = await call(principal, "GET", "/");
  expect(res.status).toBe(200);
  return homeResponseSchema.parse(await res.json()).home;
}

const LAYOUT: HomeLayout = [
  { kind: "photos", x: 0, y: 0, w: 8, h: 8 },
  { kind: "clock", x: 8, y: 0, w: 4, h: 3 },
];

test("初めは、初めの配置で、天気とニュースは選んでいない。人にも、タブレットにも見える", async () => {
  for (const principal of [adminUser, memberUser, devicePrincipal()]) {
    expect(await home(principal)).toEqual({
      layout: DEFAULT_HOME_LAYOUT,
      settings: {
        weatherSource: null,
        newsSources: [],
        photoSeconds: 20,
        quakeScope: "off",
        quakeInfoMinScale: null,
        quakePlace: null,
        quakeAlarmSound: "two-tone",
      },
      photos: [],
    });
  }
  expect((await call(null, "GET", "/")).status).toBe(401);
});

test("配置を変えられるのは、管理者だけ。変えると、家じゅうに知らせる", async () => {
  for (const principal of [memberUser, devicePrincipal()]) {
    expect((await call(principal, "PUT", "/layout", { layout: LAYOUT })).status).toBe(403);
  }
  expect((await call(null, "PUT", "/layout", { layout: LAYOUT })).status).toBe(401);

  const seen = await eventsDuring(async () => {
    const res = await call(adminUser, "PUT", "/layout", { layout: LAYOUT });
    expect(res.status).toBe(200);
    expect(homeResponseSchema.parse(await res.json()).home.layout).toEqual(LAYOUT);
  });
  expect(seen).toEqual([{ name: "home.changed", payload: {} }]);
  expect((await home()).layout).toEqual(LAYOUT);

  // 何も置かない配置にもできる
  expect((await call(adminUser, "PUT", "/layout", { layout: [] })).status).toBe(200);
  expect((await home()).layout).toEqual([]);
});

test("重なる・はみ出す・小さすぎる・同じ物が 2 つの配置は、断る", async () => {
  const bad: unknown[] = [
    [
      { kind: "clock", x: 0, y: 0, w: 4, h: 3 },
      { kind: "news", x: 3, y: 2, w: 4, h: 3 },
    ],
    [{ kind: "clock", x: 10, y: 0, w: 4, h: 3 }],
    [{ kind: "clock", x: 0, y: 6, w: 4, h: 3 }],
    [{ kind: "now", x: 0, y: 0, w: 2, h: 2 }],
    [
      { kind: "clock", x: 0, y: 0, w: 4, h: 3 },
      { kind: "clock", x: 6, y: 0, w: 4, h: 3 },
    ],
    [{ kind: "radio", x: 0, y: 0, w: 4, h: 3 }],
    [{ kind: "clock", x: -1, y: 0, w: 4, h: 3 }],
    [{ kind: "clock", x: 0.5, y: 0, w: 4, h: 3 }],
  ];
  for (const layout of bad) {
    expect((await call(adminUser, "PUT", "/layout", { layout })).status).toBe(400);
  }
  expect((await home()).layout).toEqual(DEFAULT_HOME_LAYOUT);
});

test("前の版の形の配置が残っていたら、初めの配置を出す", async () => {
  await db.homeBoard.create({
    data: { id: 1, layout: [{ kind: "radio", x: 0, y: 0, w: 1, h: 1 }] },
  });
  expect((await home()).layout).toEqual(DEFAULT_HOME_LAYOUT);
});

test("設定を変えられるのは、管理者だけ。変えた物だけが変わる", async () => {
  expect((await call(memberUser, "PATCH", "/settings", { photoSeconds: 30 })).status).toBe(403);

  const seen = await eventsDuring(async () => {
    const res = await call(adminUser, "PATCH", "/settings", { weatherSource: "weather.home" });
    expect(res.status).toBe(200);
  });
  expect(seen).toEqual([{ name: "home.changed", payload: {} }]);
  await call(adminUser, "PATCH", "/settings", {
    newsSources: ["event.sports", "event.top"],
    photoSeconds: 60,
    quakeScope: "area",
    quakeInfoMinScale: 30,
  });
  expect((await home()).settings).toEqual({
    weatherSource: "weather.home",
    // 並びは、選んだ順（画面は、この順に混ぜる）
    newsSources: ["event.sports", "event.top"],
    photoSeconds: 60,
    quakeScope: "area",
    quakeInfoMinScale: 30,
    quakePlace: null,
    quakeAlarmSound: "two-tone",
  });
  // 地震の知らせの都道府県と、速報の音は、天気予報の出どころとは別に持つ
  await call(adminUser, "PATCH", "/settings", { quakePlace: "osaka", quakeAlarmSound: "buzzer" });
  expect((await home()).settings).toMatchObject({
    weatherSource: "weather.home",
    quakePlace: "osaka",
    quakeAlarmSound: "buzzer",
  });
  // 自分で入れた音（家の音の alarm）も、選べる
  await call(adminUser, "PATCH", "/settings", { quakeAlarmSound: "custom" });
  expect((await home()).settings.quakeAlarmSound).toBe("custom");
  // 設定を変えても、配置は、そのまま
  expect((await home()).layout).toEqual(DEFAULT_HOME_LAYOUT);

  await call(adminUser, "PATCH", "/settings", { weatherSource: null, quakeInfoMinScale: null });
  expect((await home()).settings).toMatchObject({
    weatherSource: null,
    newsSources: ["event.sports", "event.top"],
    quakeScope: "area",
    quakeInfoMinScale: null,
    // 天気予報の出どころをやめても、地震の都道府県は、そのまま
    quakePlace: "osaka",
  });
  await call(adminUser, "PATCH", "/settings", { newsSources: [] });
  expect((await home()).settings.newsSources).toEqual([]);

  for (const body of [
    {},
    // 天気予報の出どころは、Home Assistant の天気（weather.*）のエンティティだけ
    { weatherSource: "camera.living" },
    { weatherSource: "weather.Home Sweet" },
    { weatherSource: "" },
    // ニュースは、HA の feedreader のフィード（event.*）だけ。10 まで、同じ物は 2 度選べない
    { newsSources: ["sensor.news"] },
    { newsSources: ["event.top", "event.top"] },
    { newsSources: "event.top" },
    { newsSources: Array.from({ length: 11 }, (_, index) => `event.feed_${index}`) },
    { photoSeconds: 1 },
    { quakeScope: "moon" },
    { quakeInfoMinScale: 35 },
    { quakePlace: "atlantis" },
    { quakeAlarmSound: "nhk" },
  ]) {
    expect((await call(adminUser, "PATCH", "/settings", body)).status).toBe(400);
  }
});

test("天気予報: 出どころを選ぶまでは、尋ねない。選ぶと、その出どころで尋ねる", async () => {
  const before = await call(memberUser, "GET", "/weather");
  expect(before.status).toBe(404);
  expect(await errorCode(before)).toBe("weather_not_set");
  expect(asked).toEqual([]);

  await call(adminUser, "PATCH", "/settings", { weatherSource: "weather.home" });
  const res = await call(devicePrincipal(), "GET", "/weather");
  expect(res.status).toBe(200);
  expect(weatherResponseSchema.parse(await res.json()).weather).toEqual(WEATHER);
  expect(asked).toEqual(["weather:weather.home"]);

  weatherUp = false;
  const down = await call(memberUser, "GET", "/weather");
  expect(down.status).toBe(502);
  expect(await errorCode(down)).toBe("weather_unavailable");
  expect((await call(null, "GET", "/weather")).status).toBe(401);
});

test("天気の出どころの一覧（Home Assistant の天気）を見られるのは、管理者だけ", async () => {
  const res = await call(adminUser, "GET", "/weather/sources");
  expect(res.status).toBe(200);
  expect(weatherSourcesResponseSchema.parse(await res.json())).toEqual(SOURCES);
  for (const principal of [memberUser, devicePrincipal()]) {
    expect((await call(principal, "GET", "/weather/sources")).status).toBe(403);
  }
  expect((await call(null, "GET", "/weather/sources")).status).toBe(401);
  // 一覧を見るだけでは、予報を尋ねない
  expect(asked).toEqual([]);
});

test("ニュース: フィードを選ぶまでは 404。選ぶと、そのフィードの見出し（覚えてある物）を、選んだ順で返す", async () => {
  const before = await call(memberUser, "GET", "/news");
  expect(before.status).toBe(404);
  expect(await errorCode(before)).toBe("news_not_set");
  expect(asked).toEqual([]);

  await call(adminUser, "PATCH", "/settings", { newsSources: ["event.top", "event.world"] });
  const res = await call(devicePrincipal(), "GET", "/news");
  expect(res.status).toBe(200);
  expect(newsResponseSchema.parse(await res.json()).news).toEqual(NEWS);
  expect(asked).toEqual(["news:event.top+event.world"]);
  expect((await call(null, "GET", "/news")).status).toBe(401);
});

test("ニュースのフィードの一覧（Home Assistant の feedreader）を見られるのは、管理者だけ", async () => {
  const res = await call(adminUser, "GET", "/news/sources");
  expect(res.status).toBe(200);
  expect(newsSourcesResponseSchema.parse(await res.json())).toEqual(FEEDS);
  for (const principal of [memberUser, devicePrincipal()]) {
    expect((await call(principal, "GET", "/news/sources")).status).toBe(403);
  }
  expect((await call(null, "GET", "/news/sources")).status).toBe(401);
});

test("写真: 管理者が入れると、入れた順に並び、誰でも見られる。消すと、無くなる", async () => {
  expect((await upload(memberUser, PNG)).status).toBe(403);
  expect((await upload(devicePrincipal(), PNG)).status).toBe(403);

  const seen = await eventsDuring(async () => {
    expect((await upload(adminUser, PNG)).status).toBe(201);
  });
  expect(seen).toEqual([{ name: "home.changed", payload: {} }]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 9, 9]);
  const second = await upload(adminUser, jpeg);
  const { photos } = homeResponseSchema.parse(await second.json()).home;
  expect(photos).toHaveLength(2);
  expect((await home()).photos).toEqual(photos);

  const [first, last] = photos;
  const file = await call(devicePrincipal(), "GET", `/photos/${first?.id}`);
  expect(file.status).toBe(200);
  expect(file.headers.get("content-type")).toBe("image/png");
  expect(file.headers.get("cache-control")).toContain("immutable");
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(PNG);
  expect((await call(memberUser, "GET", `/photos/${last?.id}`)).headers.get("content-type")).toBe(
    "image/jpeg",
  );
  expect((await call(null, "GET", `/photos/${first?.id}`)).status).toBe(401);

  expect((await call(memberUser, "DELETE", `/photos/${first?.id}`)).status).toBe(403);
  const removed = await eventsDuring(async () => {
    expect((await call(adminUser, "DELETE", `/photos/${first?.id}`)).status).toBe(204);
  });
  expect(removed).toEqual([{ name: "home.changed", payload: {} }]);
  expect((await home()).photos).toEqual([{ id: last?.id ?? "" }]);
  expect((await call(memberUser, "GET", `/photos/${first?.id}`)).status).toBe(404);

  // もう無い写真を消しても、失敗にしない（知らせもしない）
  const again = await eventsDuring(async () => {
    expect((await call(adminUser, "DELETE", `/photos/${UNKNOWN_ID}`)).status).toBe(204);
  });
  expect(again).toEqual([]);
});

test("写真: 画像でない物・大きすぎる物・上限を越える枚数は、断る", async () => {
  const text = await upload(adminUser, new TextEncoder().encode("<svg onload=alert(1)>"));
  expect(text.status).toBe(415);
  expect(await errorCode(text)).toBe("unsupported_image");

  const big = new Uint8Array(HOME_PHOTO_MAX_BYTES + 1);
  big.set(PNG);
  const tooBig = await upload(adminUser, big);
  expect(tooBig.status).toBe(413);
  expect(await errorCode(tooBig)).toBe("file_too_large");

  await db.homePhoto.createMany({
    data: Array.from({ length: HOME_PHOTO_MAX_COUNT }, () => ({
      contentType: "image/png",
      bytes: PNG,
    })),
  });
  const full = await upload(adminUser, PNG);
  expect(full.status).toBe(409);
  expect(await errorCode(full)).toBe("too_many_photos");
  expect(await db.homePhoto.count()).toBe(HOME_PHOTO_MAX_COUNT);
});

test("地震の知らせの口は、端末だけが聞ける。受けない設定の間は null（タブレットは、家の外へ、つながない）", async () => {
  for (const principal of [adminUser, memberUser]) {
    expect((await call(principal, "GET", "/quake")).status).toBe(403);
  }
  expect((await call(null, "GET", "/quake")).status).toBe(401);

  const source = async () =>
    quakeSourceResponseSchema.parse(await (await call(devicePrincipal(), "GET", "/quake")).json())
      .quake.url;
  expect(await source()).toBeNull();
  await call(adminUser, "PATCH", "/settings", { quakeScope: "all" });
  expect(await source()).toBe("wss://quake.test/ws");
  await call(adminUser, "PATCH", "/settings", { quakeScope: "off" });
  expect(await source()).toBeNull();
});

test("タブレットが受けた地震の知らせを、渡せるのは端末だけ。大きすぎる物は、断る", async () => {
  const message = { code: 556, _id: "eew-1" };
  for (const principal of [adminUser, memberUser]) {
    expect((await call(principal, "POST", "/quake", { message })).status).toBe(403);
  }
  expect(relayed).toEqual([]);

  expect((await call(devicePrincipal(), "POST", "/quake", { message })).status).toBe(204);
  expect(relayed).toEqual([message]);

  expect((await call(devicePrincipal(), "POST", "/quake", {})).status).toBe(400);
  const big = await call(devicePrincipal(), "POST", "/quake", {
    message: { code: 556, text: "あ".repeat(QUAKE_MESSAGE_MAX_BYTES) },
  });
  expect(big.status).toBe(413);
  expect(relayed).toHaveLength(1);
});
