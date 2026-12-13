/**
 * 見た目を確かめるための道具（試験ではない）。
 *
 * Vite を空いているポートで動かし、`/api/*` には作りものの返事を返して、各画面の写真を撮る。
 * 合図（WebSocket）も作りもので、つながっている端末の一覧（`hello`）と、画面ごとに決めた通話の合図を返す。
 * 通話の映像も作りもの（LiveKit にはつながない。src/calls/preview-media.ts が、その場で描いた絵を流す）。
 * カメラの映像も作りもの（Home Assistant にはつながない。camera-feed.ts が、ページの中で絵を送る）。
 * api を通していないので、これで「動く」ことは確かめられない。動きの確認は、本物の api を使う e2e で行う。
 *
 *   bun e2e/design-preview/shoot.ts            全部の画面
 *   bun e2e/design-preview/shoot.ts pair home  名前にその字を含む画面だけ
 *   SHOOT_SIZES=small,phone bun e2e/design-preview/shoot.ts rooms   大きさを絞る（small・phone・portrait・tablet・desktop）
 *   キオスク（登録済みのタブレット）の画面は、壁のタブレットの大きさだけで撮る（portrait＝縦置き・tablet＝横置き・desktop）。
 *   ほかの画面は、portrait では撮らない。スマホの幅のキオスク（枠ごと横に送れる）は、`narrowKiosk` の場面だけ撮り、崩れは数えない
 *   SHOOT_SCROLL=1 …                           送った先も撮る（`<写真>.p2.png`…。スマホの、下に隠れている所）
 *   SHOOT_PORT=5201 SHOOT_DIR=mine …           ほかの人と同時に撮る（ポートと、写真の置き場 `shots/mine/` を分ける）
 *   SHOOT_PALETTE=navy SHOOT_DIR=navy …        色合いを替えて撮る（src/ui/palette-list.ts の名前: navy・indigo-hour…。言わなければ茶）
 *
 * 写真は `e2e/design-preview/shots/<画面>.<大きさ>.<明暗>.png` に出る（git には入れない）。
 * 撮った後に、崩れ（はみ出し・切れた字・小さい押す所など）を測って、終わりに並べる（inspect.ts。`shots/inspect.json` にも出る）。
 *   SHOOT_NO_GL=1 …                            WebGL2 の無い端末の見た目（ガラスの代わりの、CSS だけの形）を撮る
 *   SHOOT_WAIT=3000 …                          撮る前に、もう少し待つ（ミリ秒。ソフトウェアの描画では、ガラスのレンズの移りが遅い）
 * 見た目の決まりは `docs/web/ui.md`。
 */
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeLayout, fakePicture } from "@comu/fake-llm";
import {
  type Camera,
  DEFAULT_HOME_LAYOUT,
  type Device,
  type Home,
  type News,
  type NewsSourcesResponse,
  type Person,
  type Room,
  type SoundEffect,
  type Switch,
  type Weather,
  type WeatherSourcesResponse,
} from "@comu/shared";
import { type BrowserContext, chromium, type Page, type Route } from "@playwright/test";
import { createServer } from "vite";
import { fakeCameraFeed } from "./camera-feed";
import { type Inspection, inspectLayout } from "./inspect";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, "../..");
// 同時に 2 つ動かす時は、写真の置き場も `SHOOT_DIR`（`shots/` の下の名前）で分ける
const SHOTS = join(HERE, "shots", process.env.SHOOT_DIR ?? "");
// 同時に 2 つ動かす時は、`SHOOT_PORT` で分ける
const PORT = Number(process.env.SHOOT_PORT ?? 5199);
/** 動きを確かめる時（`SHOOT_FRAMES=8`）: 操作の直後から、続けて撮る枚数（`<写真>.f0.png`…）。 */
const FRAMES = Number(process.env.SHOOT_FRAMES ?? 0);
const ORIGIN = `http://127.0.0.1:${PORT}`;

/** 撮る前に、もう少し待つ長さ（`SHOOT_WAIT=3000`。ミリ秒）。 */
const WAIT = Number(process.env.SHOOT_WAIT ?? 0);
/** 送った先も撮る時（`SHOOT_SCROLL=1`）の、1 画面ごとの枚数の上限。 */
const SCROLL_PAGES = process.env.SHOOT_SCROLL ? 5 : 0;

const VIEWPORTS = {
  tablet: { width: 1280, height: 800 },
  // 縦に置いた、壁のタブレット（キオスクの、いちばん狭い形）
  portrait: { width: 800, height: 1280 },
  // いちばん小さいスマホ（崩れは、ここで先に出る）
  small: { width: 360, height: 640 },
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;
type Size = keyof typeof VIEWPORTS;
const NARROW: readonly Size[] = ["small", "phone"];
/** 撮る大きさ（`SHOOT_SIZES=small,phone`。既定は全部）。 */
const SIZES = (Object.keys(VIEWPORTS) as Size[]).filter(
  (size) => !process.env.SHOOT_SIZES || process.env.SHOOT_SIZES.split(",").includes(size),
);
const SCHEMES = ["light", "dark"] as const;

// --- 作りものの返事（packages/shared のスキーマに合わせる） ---

const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

const ROOM = {
  living: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a01",
  kitchen: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a02",
  kids: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a03",
  study: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a04",
};
const DEVICE = {
  living: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f601",
  tv: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f602",
  kitchen: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f603",
  kids: "7f1d2c3b-5a6e-4f70-8a91-b2c3d4e5f604",
};

const CAMERA = {
  living: "2d4e6f80-9a1b-4c2d-8e3f-a4b5c6d7e801",
  kitchen: "2d4e6f80-9a1b-4c2d-8e3f-a4b5c6d7e802",
};

const rooms: Room[] = [
  { id: ROOM.kitchen, name: "キッチン", imageVersion: null, createdAt: iso(40 * 24 * HOUR) },
  { id: ROOM.kids, name: "こども部屋", imageVersion: null, createdAt: iso(40 * 24 * HOUR) },
  { id: ROOM.study, name: "書斎", imageVersion: null, createdAt: iso(2 * 24 * HOUR) },
  { id: ROOM.living, name: "リビング", imageVersion: null, createdAt: iso(40 * 24 * HOUR) },
];
/** 部屋の多い家（レールが送れる）。いつもの 4 部屋に、端末の無い部屋を足す。 */
const manyRooms: Room[] = [
  ...rooms,
  ...["おばあちゃんの部屋", "寝室", "玄関", "洗面所", "書庫", "客間", "二階のホール", "納戸"].map(
    (name, i): Room => ({
      id: `0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7b${String(i).padStart(2, "0")}`,
      name,
      imageVersion: null,
      createdAt: iso(2 * 24 * HOUR),
    }),
  ),
];
const devices: Device[] = [
  {
    id: DEVICE.living,
    name: "リビングのタブレット",
    roomId: ROOM.living,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: iso(20_000),
    createdAt: iso(40 * 24 * HOUR),
  },
  {
    id: DEVICE.tv,
    name: "テレビの横",
    roomId: ROOM.living,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: iso(3 * HOUR + 5 * MIN),
    createdAt: iso(30 * 24 * HOUR),
  },
  {
    id: DEVICE.kitchen,
    name: "キッチンのタブレット",
    roomId: ROOM.kitchen,
    autoAnswer: true,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: iso(26 * HOUR),
    createdAt: iso(30 * 24 * HOUR),
  },
  {
    id: DEVICE.kids,
    name: "こども部屋のタブレット",
    roomId: ROOM.kids,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    lastSeenAt: null,
    createdAt: iso(HOUR),
  },
];
/** 部屋に置いたカメラ。リビングのは首振りでき、キッチンのは、いま映せない。 */
const cameras: Camera[] = [
  {
    id: CAMERA.living,
    name: "リビングのカメラ",
    roomId: ROOM.living,
    entityId: "camera.living_room",
    available: true,
    panTilt: true,
    panTiltHome: true,
    createdAt: iso(10 * 24 * HOUR),
  },
  {
    id: CAMERA.kitchen,
    name: "勝手口",
    roomId: ROOM.kitchen,
    entityId: "camera.kitchen_door",
    available: false,
    panTilt: false,
    panTiltHome: false,
    createdAt: iso(10 * 24 * HOUR),
  },
];

const SWITCH = {
  light: "6c8d0e1f-2a3b-4c4d-9e5f-a6b7c8d9e001",
  fan: "6c8d0e1f-2a3b-4c4d-9e5f-a6b7c8d9e002",
  stand: "6c8d0e1f-2a3b-4c4d-9e5f-a6b7c8d9e003",
  study: "6c8d0e1f-2a3b-4c4d-9e5f-a6b7c8d9e004",
};

/** 部屋に置いた照明とスイッチ（場面が `withSwitches` で使う。既定の場面には、置いていない）。 */
const switchOf = (
  id: string,
  name: string,
  roomId: string,
  entityId: string,
  state: "on" | "off" | "entity" | "home_assistant",
): Switch => ({
  id,
  name,
  roomId,
  entityId,
  kind: entityId.startsWith("light.") ? "light" : "switch",
  available: state === "on" || state === "off",
  on: state === "on",
  unavailableReason: state === "entity" || state === "home_assistant" ? state : null,
  createdAt: iso(5 * 24 * HOUR),
});
/** リビング: 点いている照明・切れている扇風機・HA で使えない照明。書斎: 消えている照明だけ。 */
const switches: Switch[] = [
  switchOf(SWITCH.light, "リビングの照明", ROOM.living, "light.living_room", "on"),
  switchOf(SWITCH.fan, "扇風機", ROOM.living, "switch.fan", "off"),
  switchOf(SWITCH.stand, "フロアスタンド", ROOM.living, "light.floor_stand", "entity"),
  switchOf(SWITCH.study, "書斎の照明", ROOM.study, "light.study", "off"),
];

const admin = {
  kind: "user",
  userId: "3e9a1c52-7b84-4d16-a2f0-5c6d7e8f9a01",
  name: "田中 あきら",
  email: "akira@example.com",
  isAdmin: true,
};
const member = {
  ...admin,
  userId: "3e9a1c52-7b84-4d16-a2f0-5c6d7e8f9a02",
  name: "田中 みのり",
  email: "minori@example.com",
  isAdmin: false,
};
const tablet = {
  kind: "device",
  deviceId: DEVICE.living,
  name: "リビングのタブレット",
  roomId: ROOM.living,
};
/** ログインしたことのある人（`GET /api/users`。名前の順）。 */
const people: Person[] = [
  { id: "3e9a1c52-7b84-4d16-a2f0-5c6d7e8f9a03", name: "田中 そら" },
  { id: admin.userId, name: admin.name },
  { id: member.userId, name: member.name },
];

/** いまつながっている端末（リビングとキッチンのタブレット）。 */
const ONLINE = [DEVICE.living, DEVICE.kitchen];
/** 通話の画面のための、つながっている端末（こども部屋も）。 */
const ONLINE_MORE = [...ONLINE, DEVICE.kids];
/** いま画面を開いている人（自分のほかに、「人」のタブに出る）。 */
const ONLINE_PEOPLE = people.map((person) => person.id);

// --- 作りもののホームの画面（配置・天気・ニュース・写真） ---

const PHOTO = [
  "6b1c2d3e-4f50-4a61-8b72-c3d4e5f6a701",
  "6b1c2d3e-4f50-4a61-8b72-c3d4e5f6a702",
  "6b1c2d3e-4f50-4a61-8b72-c3d4e5f6a703",
];
const home: Home = {
  layout: DEFAULT_HOME_LAYOUT,
  settings: {
    weatherSource: "weather.tokyo",
    newsSources: ["event.top_news", "event.nation_news", "event.science_news"],
    photoSeconds: 20,
    quakeScope: "area",
    quakeInfoMinScale: 30,
    quakePlace: "tokyo",
    quakeAlarmSound: "two-tone",
  },
  photos: PHOTO.map((id) => ({ id })),
};

/** 写真立ての写真（その場で描いた、景色の絵。4:3）。 */
const photoArt = [
  // 朝の山
  `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b267"/><stop offset="1" stop-color="#fde4cf"/></linearGradient>
   <rect width="1200" height="900" fill="url(#s)"/><circle cx="820" cy="330" r="90" fill="#fff4d6"/>
   <path d="M0 640 L300 330 L520 560 L760 280 L1200 700 V900 H0Z" fill="#6d597a"/>
   <path d="M0 760 L380 520 L700 760 L1000 560 L1200 680 V900 H0Z" fill="#355070"/>`,
  // 海と舟
  `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ea8de"/><stop offset="1" stop-color="#caf0f8"/></linearGradient>
   <rect width="1200" height="900" fill="url(#s)"/><circle cx="260" cy="220" r="70" fill="#fffbe6"/>
   <rect y="540" width="1200" height="360" fill="#1e6091"/><rect y="540" width="1200" height="24" fill="#52b69a"/>
   <path d="M700 520 L700 330 L820 520Z" fill="#ffffff"/><path d="M620 530 H860 L820 580 H660Z" fill="#9c6644"/>`,
  // 花の丘
  `<rect width="1200" height="900" fill="#bde0fe"/><circle cx="980" cy="180" r="80" fill="#fff3b0"/>
   <path d="M0 520 Q600 360 1200 520 V900 H0Z" fill="#80b918"/><path d="M0 680 Q600 560 1200 700 V900 H0Z" fill="#55a630"/>
   ${Array.from({ length: 36 }, (_, i) => {
     const x = (i * 137) % 1200;
     const y = 600 + ((i * 59) % 280);
     const color = ["#ff70a6", "#ffd670", "#ffffff", "#ff9770"][i % 4];
     return `<circle cx="${x}" cy="${y}" r="${14 + (i % 3) * 5}" fill="${color}"/>`;
   }).join("")}`,
].map(
  (art) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">${art}</svg>`,
);

const DAY = 24 * HOUR;
/** 日本の暦の日付（YYYY-MM-DD）。 */
const japanDate = (daysLater: number) =>
  new Date(now + 9 * HOUR + daysLater * DAY).toISOString().slice(0, 10);
const forecast = [
  { code: 1, max: 16.2, min: 8.4, rainChance: 10 },
  { code: 61, max: 12.1, min: 7.8, rainChance: 80 },
  { code: 3, max: 13.3, min: 6.2, rainChance: 30 },
  { code: 0, max: 15.6, min: 5.1, rainChance: 0 },
  { code: 2, max: 14.8, min: 6.9, rainChance: 20 },
].map((day, index) => ({ date: japanDate(index), ...day, sunrise: "06:31", sunset: "16:28" }));
/** Home Assistant にある天気（管理の「天気・ニュース」で選ぶ）。 */
const weatherSources: WeatherSourcesResponse = {
  homeAssistant: "connected",
  sources: [
    { id: "weather.tokyo", name: "東京", available: true },
    { id: "weather.forecast_home", name: "Forecast Home", available: true },
    { id: "weather.backyard", name: "庭の観測所", available: false },
  ],
};

const weather: Weather = {
  placeName: "東京",
  current: { temperature: 14.6, code: 1, isDay: true },
  days: forecast,
  hours: forecast.flatMap((day) =>
    Array.from({ length: 24 }, (_, hour) => ({
      time: `${day.date}T${String(hour).padStart(2, "0")}:00`,
      // 14 時に、いちばん高い
      temperature: day.min + (day.max - day.min) * (1 - Math.abs(hour - 14) / 14),
      code: day.code,
      isDay: hour >= 7 && hour < 17,
      rainChance: day.rainChance,
      rain: day.code === 61 && hour >= 9 && hour < 15 ? 1.2 : 0,
      wind: 2 + (hour % 5),
    })),
  ),
  fetchedAt: iso(5 * MIN),
};
/** Home Assistant にあるニュースのフィード（feedreader。管理の「天気・ニュース」で選ぶ）。 */
const newsSources: NewsSourcesResponse = {
  homeAssistant: "connected",
  sources: [
    { id: "event.top_news", name: "主なニュース", available: true },
    { id: "event.nation_news", name: "国内", available: true },
    { id: "event.science_news", name: "科学", available: true },
    { id: "event.sports_news", name: "スポーツ", available: true },
    { id: "event.town_news", name: "まちの知らせ", available: false },
  ],
};
/** 作りものの見出し（どれも、この道具のための作り話）。 */
const news: News = {
  sourceName: "Home Assistant",
  items: [
    {
      title: "駅前の図書館が新しくなり、あすから夜 9 時まで開館",
      topic: "主なニュース",
      source: "まちの新聞",
      publishedAt: iso(40 * MIN),
      related: [
        { title: "新しい図書館、こども向けの読み聞かせの部屋も", source: "となり町タイムズ" },
      ],
    },
    {
      title: "週末は広い範囲で晴れ　紅葉が見ごろに",
      topic: "国内",
      source: "そら放送",
      publishedAt: iso(2 * HOUR),
    },
    {
      title: "小惑星の砂から、水を含む鉱物を見つけたと発表",
      topic: "科学",
      source: "サイエンス通信",
      publishedAt: iso(3 * HOUR),
    },
    {
      title: "商店街で冬の市　温かい汁物の店が並ぶ",
      topic: "国内",
      source: "まちの新聞",
      publishedAt: iso(5 * HOUR),
    },
    {
      title: "新しい路線バス、来月から朝の便を増やす",
      topic: "主なニュース",
      source: null,
      publishedAt: null,
    },
  ],
  fetchedAt: iso(5 * MIN),
};

/** サウンドパネルの効果音（初めからの 4 つと、管理者が入れた 1 つ）。 */
const soundEffects: SoundEffect[] = [
  { kind: "built-in", id: "pinpon", name: "ピンポン" },
  { kind: "built-in", id: "chime", name: "チャイム" },
  { kind: "built-in", id: "fanfare", name: "ファンファーレ" },
  { kind: "built-in", id: "boo", name: "ブッブー" },
  { kind: "file", id: "8e1f2a3b-4c5d-4e6f-9a0b-c1d2e3f4a501", name: "ごはんだよ", version: "1" },
];

/** 返事。`contentType` を書くと、本文（字）をそのまま返す（画像など）。書かなければ JSON。 */
type Reply = { status?: number; body?: unknown; contentType?: string };
/** 返事。関数にすると、リクエストのヘッダを見て返事を変えられる（登録した直後の `GET /api/me` など）。 */
type Api = Record<
  string,
  // "hang" は、返事をしない（返事を待っている途中の画面を撮る）
  Reply | "abort" | "hang" | ((headers: Record<string, string>) => Reply)
>;

const error = (status: number, code: string): Reply => ({
  status,
  body: { error: { code, message: "preview" } },
});

/** よく使う返事の組。画面ごとに、上書きして使う。 */
function apiFor(principal: unknown, overrides: Api = {}): Api {
  return {
    "GET /api/me": { body: { principal } },
    "GET /api/rooms": { body: { rooms } },
    "GET /api/devices": { body: { devices } },
    "GET /api/cameras": { body: { cameras } },
    "GET /api/switches": { body: { switches: [] } },
    "GET /api/users": { body: { users: people } },
    "GET /api/sounds": { body: { sounds: [] } },
    "GET /api/sounds/effects": { body: { effects: soundEffects } },
    "POST /api/realtime/ticket": {
      body: { ticket: "preview-ticket", expiresAt: new Date(now + 30_000).toISOString() },
    },
    "GET /api/calls/current": { body: { call: null } },
    "GET /api/calls/ongoing": { body: { calls: [] } },
    "GET /api/calls/missed": { body: { calls: [] } },
    "GET /api/home": { body: { home } },
    "GET /api/home/weather": { body: { weather } },
    "GET /api/home/news": { body: { news } },
    "GET /api/home/news/sources": { body: newsSources },
    ...Object.fromEntries(
      PHOTO.map((id, index) => [
        `GET /api/home/photos/${id}`,
        { body: photoArt[index], contentType: "image/svg+xml" },
      ]),
    ),
    ...overrides,
  };
}

/** 車を見るカメラの、いまの 1 枚（作り物。車庫の前に、車が 1 台）。 */
const carSnapshot = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#8fa3ad"/><rect y="150" width="640" height="210" fill="#6f6a63"/><rect x="60" y="40" width="250" height="130" fill="#d8cfc0"/><rect x="90" y="80" width="190" height="90" fill="#57504a"/><path d="M330 250l28-52h150l34 52h34v54H318v-54z" fill="#2f5d8a"/><path d="M368 244l16-34h56v34zM452 244v-34h46l22 34z" fill="#cfe1ee"/><circle cx="376" cy="304" r="24" fill="#1f1c1a"/><circle cx="532" cy="304" r="24" fill="#1f1c1a"/></svg>`;
/** 車がない時の 1 枚（作り物）。 */
const carSnapshotAway = carSnapshot.replace(/<path.*<circle[^>]*\/><circle[^>]*\/>/, "");
const CAR_REF = [
  "c0000000-0000-4000-8000-000000000001",
  "c0000000-0000-4000-8000-000000000002",
  "c0000000-0000-4000-8000-000000000003",
  "c0000000-0000-4000-8000-000000000004",
  "c0000000-0000-4000-8000-000000000005",
] as const;
const carNow = {
  enabled: true,
  watching: true,
  state: "home",
  since: iso(3 * HOUR),
  checkedAt: iso(0),
};
/** 車を見張っている家（リビングのカメラ。見本は、ある時 3 枚・ない時 2 枚）。 */
const withCar: Api = {
  "GET /api/car": { body: { car: carNow } },
  "GET /api/car/watch": {
    body: {
      watch: {
        cameraId: CAMERA.living,
        region: { x: 0.45, y: 0.45, width: 0.5, height: 0.5 },
        references: CAR_REF.map((id, index) => ({
          id,
          label: index < 3 ? "home" : "away",
          createdAt: iso((10 - index) * HOUR),
        })),
        lastCheck: { state: "home", homeScore: 0.83, awayScore: 0.52, at: iso(0) },
        modelName: "dinov3-vits16",
      },
    },
  },
  "GET /api/car/snapshot": { body: carSnapshot, contentType: "image/svg+xml" },
  ...Object.fromEntries(
    CAR_REF.map((id, index) => [
      `GET /api/car/references/${id}/picture`,
      { body: index < 3 ? carSnapshot : carSnapshotAway, contentType: "image/svg+xml" },
    ]),
  ),
};

/** リビングとキッチンに、管理者が画像を入れてある家。 */
const withRoomPhotos: Api = {
  "GET /api/rooms": {
    body: {
      rooms: rooms.map((room) =>
        room.id === ROOM.living || room.id === ROOM.kitchen ? { ...room, imageVersion: "1" } : room,
      ),
    },
  },
  [`GET /api/rooms/${ROOM.living}/image`]: { body: photoArt[0], contentType: "image/svg+xml" },
  [`GET /api/rooms/${ROOM.kitchen}/image`]: { body: photoArt[1], contentType: "image/svg+xml" },
};

/** LLM の接続先が入れてあるサーバー。絵を頼むと、決まった絵を 4 枚、配置の案を頼むと、決まった配置を 3 つ返す。 */
const withLlm: Api = {
  "GET /api/llm": { body: { llm: { available: true } } },
  "POST /api/llm/room-pictures": {
    body: { pictures: [0, 1, 2, 3].map((index) => ({ svg: fakePicture(index) })) },
  },
  "POST /api/llm/home-layouts": { body: { layouts: [0, 1, 2].map(fakeLayout) } },
};

/** 照明とスイッチを置いてある家（リビングに 3 つ、書斎に 1 つ）。 */
const withSwitches: Api = { "GET /api/switches": { body: { switches } } };
/** api が Home Assistant につながっていない時（照明とスイッチは、どれも使えない）。 */
const withSwitchesHaOff: Api = {
  "GET /api/switches": {
    body: {
      switches: switches.map((item) => ({
        ...item,
        available: false,
        on: false,
        unavailableReason: "home_assistant",
      })),
    },
  },
};
/** 点ける・消すを押すと、HA が断る。 */
const withSwitchFailing: Api = {
  ...withSwitches,
  [`POST /api/switches/${SWITCH.fan}/state`]: error(502, "switch_failed"),
};

/** 部屋も端末も無い家（管理者が、まだ何も登録していない）。 */
const nothing: Api = {
  "GET /api/rooms": { body: { rooms: [] } },
  "GET /api/devices": { body: { devices: [] } },
  "GET /api/cameras": { body: { cameras: [] } },
};

const pairingStarted: Reply = {
  status: 201,
  body: {
    code: "482913",
    pairingSecret: "preview-secret",
    expiresAt: new Date(now + 10 * MIN).toISOString(),
  },
};

// --- 作りものの通話 ---

const CALL = "5a0c7d1e-2b3f-4a60-9c81-d2e3f4a5b601";
/** 通話の中の 1 人ずつの id（LiveKit の中での名乗り）。 */
const PARTY = {
  member: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e501",
  living: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e502",
  kitchen: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e503",
  kids: "9c2e4f60-1a2b-4c3d-8e4f-a1b2c3d4e504",
};

type State = "ringing" | "joined" | "declined" | "missed" | "left";
type Party = { who: keyof typeof PARTY; state?: State; autoJoin?: boolean };

function party({ who, state, autoJoin = false }: Party, role: "caller" | "callee") {
  const base = {
    id: PARTY[who],
    role,
    autoJoin,
    state: state ?? (role === "caller" ? "joined" : "ringing"),
  };
  if (who === "member") {
    return {
      ...base,
      deviceId: null,
      userId: member.userId,
      name: member.name,
      roomId: null,
      roomName: null,
    };
  }
  const device = devices.find((d) => d.id === DEVICE[who]);
  const room = rooms.find((r) => r.id === device?.roomId);
  return {
    ...base,
    deviceId: DEVICE[who],
    userId: null,
    name: device?.name ?? "",
    roomId: room?.id ?? null,
    roomName: room?.name ?? null,
  };
}

function callOf(options: {
  kind?: "call" | "broadcast";
  caller: Party;
  callees: Party[];
  ended?: "hung_up" | "cancelled" | "declined" | "no_answer" | "failed";
}) {
  const callees = options.callees.map((callee) => party(callee, "callee"));
  const active = callees.some((callee) => callee.state === "joined");
  return {
    id: CALL,
    kind: options.kind ?? "call",
    status: options.ended ? "ended" : active ? "active" : "ringing",
    endReason: options.ended ?? null,
    participants: [party(options.caller, "caller"), ...callees],
    createdAt: iso(5_000),
    ringUntil: new Date(now + 40_000).toISOString(),
    answeredAt: active ? iso(1_000) : null,
    endedAt: options.ended ? iso(0) : null,
  };
}

/** 作りものの映像（src/calls/preview-media.ts）に渡す、相手の様子。 */
type MediaScript = {
  remotes?: Array<{ id: string; camera?: boolean; mic?: boolean; speaking?: boolean }>;
  /** こちらの声が出ている。 */
  speaking?: boolean;
  link?: "connected" | "reconnecting";
  audioBlocked?: boolean;
  mic?: "on" | "off" | "unavailable";
  camera?: "on" | "off" | "unavailable";
  /** つないでから、この長さ（ミリ秒）で、サーバーが映像の部屋を閉じたことにする。 */
  closeAfter?: number;
};

/** `POST /api/calls`・`answer` の返事。 */
function joined(call: unknown, script: MediaScript = {}, canPublish = true, status = 200): Reply {
  return {
    status,
    body: { call, media: { url: "preview:", token: JSON.stringify(script), canPublish } },
  };
}

const ANSWER = `POST /api/calls/${CALL}/answer`;
const callMessage = (call: unknown) => ({ type: "call", call });

const memberCallsLiving = callOf({ caller: { who: "member" }, callees: [{ who: "living" }] });
const memberCallsTwo = callOf({
  caller: { who: "member" },
  callees: [{ who: "living" }, { who: "kids" }],
});
const kitchenCallsLiving = callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }] });
/** 人（スマホ・パソコンの画面）への呼び出し。 */
const kitchenCallsMember = callOf({ caller: { who: "kitchen" }, callees: [{ who: "member" }] });
const kitchenTalksToMember = callOf({
  caller: { who: "kitchen" },
  callees: [{ who: "member", state: "joined" }],
});
const kitchenTalksToLiving = callOf({
  caller: { who: "kitchen" },
  callees: [{ who: "living", state: "joined" }],
});
/** 自動で出る端末への呼び出し（鳴らさずに、ひとりでに入る）。 */
const kitchenCallsLivingAuto = callOf({
  caller: { who: "kitchen" },
  callees: [{ who: "living", autoJoin: true }],
});
const kitchenStartsBroadcast = callOf({
  kind: "broadcast",
  caller: { who: "kitchen" },
  callees: [
    { who: "living", autoJoin: true },
    { who: "kids", autoJoin: true },
  ],
});
const kitchenBroadcasts = callOf({
  kind: "broadcast",
  caller: { who: "kitchen" },
  callees: [
    { who: "living", state: "joined", autoJoin: true },
    { who: "kids", state: "joined", autoJoin: true },
  ],
});

/** キッチンとこども部屋が通話中（ホームの「いまの様子」の写真のため。リビングの端末も、スマホの人も入っていない）。 */
const kitchenTalksToKids = callOf({
  caller: { who: "kitchen" },
  callees: [{ who: "kids", state: "joined" }],
});

// --- 撮る画面 ---

type Scene = {
  name: string;
  path: string;
  api: Api;
  /** 端末トークンを持った状態（登録済みのタブレット）で開く。 */
  deviceToken?: boolean;
  /** スマホの幅でも撮る、キオスクの場面（枠ごと横に送れる所を見る。崩れは数えない）。 */
  narrowKiosk?: boolean;
  /** 合図（WebSocket）でつながっている端末。"down" は、サーバーとつながらない。既定は `ONLINE`。 */
  online?: string[] | "down";
  /** 合図がつながった直後に、サーバーから届くメッセージ（通話の呼び出しなど）。 */
  push?: unknown[];
  /** 文字サイズ（クライアントは「設定」、キオスクは「その他」で選ぶ物。ブラウザが覚えている）。既定は「標準」。 */
  textSize?: "large";
  /**
   * 開いておく行き先（ブラウザのタブが覚えている）。既定はホーム。
   * クライアントは src/client/place.ts（home・rooms・room・people・settings）、キオスクは src/kiosk/place.ts。
   */
  place?: { kind: string; roomId?: string; cameraId?: string };
  /** 写真を撮る前にする操作。 */
  act?: (page: Page) => Promise<void>;
};

const open = (label: string) => (page: Page) => page.getByRole("button", { name: label }).click();
/** 行き先の列（キオスクは左のレール、クライアントは上の帯）で、行き先を選ぶ。 */
const go = (name: string) => (page: Page) =>
  page
    .getByRole("navigation", { name: "行き先" })
    .filter({ visible: true })
    .getByRole("button", { name })
    .first()
    .click();
/** キオスク（`/kiosk`。タブレット）の画面か。ほかは、クライアント（`/ui`）。 */
const onKiosk = (page: Page) => new URL(page.url()).pathname.startsWith("/kiosk");
/**
 * 部屋を、「部屋」の一覧から開く画面か。クライアントは、どの幅でも（レールに、部屋は並ばない）。
 * キオスクは、どの幅でも、レールの部屋から。
 */
const viaRoomIndex = (page: Page) => !onKiosk(page);
/** クライアントの「設定」（管理者には、部屋と端末を、追加する・変える所も）を開く。 */
const manage = go("設定");
/** 管理のタブを開いてから、ボタンを押す。 */
const manageThen = (label: string) => async (page: Page) => {
  await manage(page);
  await open(label)(page);
};
/** 管理の「部屋の変更」（書斎）で、「絵を作る」を押す（絵を作る所）。 */
const drawRoomPictures = async (page: Page) => {
  await manageThen("部屋「書斎」を変更")(page);
  await open("絵を作る")(page);
  await page.getByRole("dialog", { name: "部屋の絵を作る" }).waitFor();
};
/** 管理の「端末を追加」で、Home Assistant の機器を選ぶ（HA の機器の一覧）。 */
const addFromHomeAssistant = async (page: Page) => {
  await manageThen("端末を追加")(page);
  await page.getByRole("button", { name: "Home Assistant の機器", exact: true }).click();
  await page.getByRole("group", { name: "Home Assistant の機器" }).waitFor();
};
/** 管理の「キオスクのホーム」の「配置を変える」で、「配置の案を作る」を押す（配置の案を作る所）。 */
const proposeLayouts = async (page: Page) => {
  await manageThen("配置を変える")(page);
  await page.getByRole("button", { name: "配置の案を作る", exact: true }).click();
  await page.getByRole("dialog", { name: "配置の案を作る" }).waitFor();
};
/** 管理の「端末を追加」で、タブレットを選ぶ（番号を入れる所）。 */
const addTablet = async (page: Page) => {
  await manageThen("端末を追加")(page);
  await page.getByRole("button", { name: "タブレット", exact: true }).click();
};
/** リビング（タブレットとカメラのある部屋）を開いておく。 */
const LIVING = { kind: "room", roomId: ROOM.living } as const;
/**
 * タブレットのある部屋の面を開いて、そのタブレットの行が出るまで待つ
 * （キオスクはレールの部屋、クライアントは「部屋」の一覧から）。
 */
const openTablet = (device: string) => async (page: Page) => {
  const roomId = devices.find((each) => each.name === device)?.roomId;
  const room = rooms.find((each) => each.id === roomId)?.name ?? "";
  if (viaRoomIndex(page)) {
    await go("部屋")(page);
    await page
      .getByRole("list", { name: "部屋" })
      .getByRole("button", { name: room, exact: true })
      .click();
  } else await go(room)(page);
  await page.getByRole("article", { name: device }).waitFor();
};
/** タブレットの行の「呼ぶ」を押す（鳴るのは、そのタブレット 1 台）。 */
const callTablet = (device: string) => async (page: Page) => {
  await openTablet(device)(page);
  await open(`「${device}」を呼び出す`)(page);
};
/** タブレットの行の「音」を押して、効果音の並びが出るまで待つ。 */
const soundsOf = (device: string) => async (page: Page) => {
  await openTablet(device)(page);
  await open(`「${device}」で音を鳴らす`)(page);
  await page.getByRole("list", { name: "効果音" }).waitFor();
};
/**
 * カメラの面を、直に開いておく（部屋の面で、カメラを開いた後と同じ行き先）。見出し（カメラの名前）が出るまで待つ。
 * 場面に `...openCamera(…)` で混ぜる。
 */
const openCamera = (roomId: string, cameraId: string, name: string) => ({
  place: { kind: "room", roomId, cameraId },
  act: (page: Page) => page.getByRole("heading", { level: 1, name, exact: true }).waitFor(),
});
/** リビングのカメラ（首振りできる）を開いておく。 */
const LIVING_CAMERA = openCamera(ROOM.living, CAMERA.living, "リビングのカメラ");
/** カメラの面を開き、映り始めたら「大きく映す」を押す（狭い画面には無いので、そのまま）。 */
const widenCamera = async (page: Page) => {
  await LIVING_CAMERA.act(page);
  await page.waitForFunction(
    () => (document.querySelector("figure video") as HTMLVideoElement | null)?.videoWidth,
  );
  const widen = page.getByRole("button", { name: "大きく映す" });
  if (await widen.isVisible()) {
    await widen.click();
    await page.getByRole("button", { name: "元の大きさに戻す" }).waitFor();
  }
};
/**
 * 映っているカメラを、つなぎ直させる（画面が裏に回って、戻った時と同じ）。つなぎ直す時の返事は `reply`
 * （"hang" は、返事をしない＝つないでいる途中のまま）。作りものの映像（camera-feed.ts）の前で横取りする。
 */
const reconnectCamera = (answer: "hang" | Reply) => async (page: Page) => {
  await LIVING_CAMERA.act(page);
  await page.waitForFunction(
    () => (document.querySelector("figure video") as HTMLVideoElement | null)?.videoWidth,
  );
  const reply = answer === "hang" ? answer : { status: answer.status ?? 200, body: answer.body };
  await page.evaluate((reply) => {
    const before = window.fetch;
    const intercept = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = input instanceof Request ? input.url : String(input);
      if (!/\/api\/cameras\/[^/]+\/webrtc$/.test(new URL(url, location.href).pathname)) {
        return before(input, init);
      }
      if (reply === "hang") return new Promise<Response>(() => {});
      return Promise.resolve(Response.json(reply.body, { status: reply.status }));
    };
    // 型は Bun の fetch（`preconnect` を持つ）になっているが、ページの中の fetch は、ブラウザの物
    window.fetch = intercept as typeof window.fetch;
  }, reply);
  const visibility = (state: string) =>
    page.evaluate((state) => {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await visibility("hidden");
  await page.waitForTimeout(150);
  await visibility("visible");
};
/**
 * サーバーとつながっていない知らせが出るのを待つ（キオスクのホームと、部屋の面の下の帯）。狭い画面のホームでは、
 * 配置の中の「いまの様子」は隠してあり、その中にも同じ知らせがあるので、見えている物だけを見る。
 */
const serverLost = (page: Page) =>
  page.getByText("サーバーとつながっていません").filter({ visible: true }).first().waitFor();
/**
 * 「放送・まとめて呼ぶ」を開く（キオスクの広い画面は、部屋の面の下の帯から。クライアントと狭い画面は、「部屋」の一覧のいちばん上から）。
 */
const startTogether = async (page: Page) => {
  if (viaRoomIndex(page)) await go("部屋")(page);
  else await go("リビング")(page);
  await open("放送・まとめて呼ぶ")(page);
};

/** 出られなかった呼び出し（新しい順）。キッチンから 2 回。 */
const missedCalls = [
  {
    callId: "5a0c1e2f-3b4d-4e5f-8a6b-7c8d9e0f1a01",
    from: {
      deviceId: DEVICE.kitchen,
      userId: null,
      name: "キッチンのタブレット",
      roomId: ROOM.kitchen,
      roomName: "キッチン",
    },
    at: iso(12 * MIN),
  },
  {
    callId: "5a0c1e2f-3b4d-4e5f-8a6b-7c8d9e0f1a02",
    from: {
      deviceId: DEVICE.kitchen,
      userId: null,
      name: "キッチンのタブレット",
      roomId: ROOM.kitchen,
      roomName: "キッチン",
    },
    at: iso(40 * MIN),
  },
];

/** Home Assistant にあるカメラと機器（管理の「端末を追加」「カメラの変更」）。 */
const cameraSources = {
  status: "connected",
  sources: [
    { entityId: "camera.entrance", name: "玄関のカメラ", available: true, cameraId: null },
    {
      entityId: "camera.living_room",
      name: "リビングのカメラ",
      available: true,
      cameraId: CAMERA.living,
    },
  ],
  otherDevices: [{ id: "ha-sensor-1", name: "玄関のセンサー", detail: "Aqara MS-S02" }],
};

/** Home Assistant にある照明とスイッチ（管理の「端末を追加」）。リビングの照明は、もう置いてある。 */
const switchSources = {
  status: "connected",
  sources: [
    {
      entityId: "light.living_room",
      name: "リビングの照明",
      kind: "light",
      available: true,
      switchId: SWITCH.light,
    },
    {
      entityId: "light.bedroom",
      name: "寝室の照明",
      kind: "light",
      available: true,
      switchId: null,
    },
    { entityId: "switch.fan", name: "扇風機", kind: "switch", available: false, switchId: null },
  ],
};

const SCENES: Scene[] = [
  { name: "login", path: "/ui", api: apiFor(null) },
  { name: "login-failed", path: "/?login=failed", api: apiFor(null) },
  { name: "login-large", path: "/ui", api: apiFor(null), textSize: "large" },
  {
    name: "unreachable",
    path: "/",
    api: { "GET /api/me": "abort" },
    // 何度かやり直してから、届かない画面になる
    act: (page) => page.getByText("いまは使えません").waitFor(),
  },

  // 「home-」は、ログインした人の画面（クライアント）の、初めのタブ（ホーム＝すぐ呼べる一覧）
  { name: "home-admin", path: "/", api: apiFor(admin) },
  { name: "home-member", path: "/", api: apiFor(member) },
  { name: "home-admin-empty", path: "/", api: apiFor(admin, nothing) },
  { name: "home-member-empty", path: "/", api: apiFor(member, nothing) },
  {
    // 部屋と端末の一覧が取れない時。ホーム（すぐ呼べる一覧）に、失敗の知らせと「もう一度試す」が出る
    name: "home-list-error",
    path: "/",
    api: apiFor(admin, { "GET /api/rooms": "abort", "GET /api/devices": "abort" }),
    act: (page) => page.getByRole("button", { name: "もう一度試す" }).waitFor({ timeout: 8_000 }),
  },

  // クライアントの部屋の面（「rooms-」。細い線の一覧で、行の上で呼ぶ・音・映す）と、部屋の一覧（「rooms-index」）
  // リビング: 呼べるタブレット 1 台（主役の「呼ぶ」）・つながらないタブレット・首振りできるカメラ
  { name: "rooms-admin", path: "/", api: apiFor(admin), place: LIVING },
  { name: "rooms-member", path: "/", api: apiFor(member), place: LIVING },
  { name: "rooms-large", path: "/", api: apiFor(member), place: LIVING, textSize: "large" },
  {
    // 呼べるタブレットが 2 台ある部屋: 見出しに「リビング を呼ぶ」（主役）。行の「呼ぶ」は、ふつうのボタン
    name: "rooms-two-callable",
    path: "/",
    api: apiFor(member),
    online: [...ONLINE, DEVICE.tv],
    place: LIVING,
  },
  {
    // 通話の途中のタブレット（「通話中」の札。呼べないが、音は鳴らせる）と、見出しの下の「いまの通話」
    name: "rooms-in-call",
    path: "/",
    api: apiFor(member, { "GET /api/calls/ongoing": { body: { calls: [kitchenTalksToLiving] } } }),
    place: LIVING,
  },
  {
    // サーバーとつながっていない間は、「分かりません」
    name: "rooms-lost",
    path: "/",
    api: apiFor(member),
    online: "down",
    place: LIVING,
    act: serverLost,
  },
  // リビングに、照明とスイッチ（点いている・切れている・使えない）
  { name: "rooms-switches", path: "/", api: apiFor(member, withSwitches), place: LIVING },
  {
    // 照明だけの部屋（書斎）は、一覧の行で「照明」と言う
    name: "rooms-index-switches",
    path: "/",
    api: apiFor(member, withSwitches),
    place: { kind: "rooms" },
  },
  {
    name: "rooms-switches-large",
    path: "/",
    api: apiFor(member, withSwitches),
    place: LIVING,
    textSize: "large",
  },
  {
    name: "rooms-switches-ha-off",
    path: "/",
    api: apiFor(member, withSwitchesHaOff),
    place: LIVING,
  },
  {
    name: "rooms-switch-failed",
    path: "/",
    api: apiFor(member, withSwitchFailing),
    place: LIVING,
    act: async (page) => {
      await open("「扇風機」を入れる")(page);
      await page.getByRole("alert").filter({ hasText: "操作できませんでした" }).waitFor();
    },
  },
  // キッチン: タブレット 1 台と、いま映せないカメラ
  {
    name: "rooms-kitchen",
    path: "/",
    api: apiFor(member),
    place: { kind: "room", roomId: ROOM.kitchen },
  },
  // こども部屋: つながらないタブレット 1 台だけ
  {
    name: "rooms-kids",
    path: "/",
    api: apiFor(member),
    place: { kind: "room", roomId: ROOM.kids },
  },
  // 書斎: 端末の無い部屋（管理者には、「設定」で足せることを言う）
  {
    name: "rooms-study-empty",
    path: "/",
    api: apiFor(admin),
    place: { kind: "room", roomId: ROOM.study },
  },
  { name: "rooms-index", path: "/", api: apiFor(member), place: { kind: "rooms" } },
  {
    name: "rooms-admin-empty",
    path: "/",
    api: apiFor(admin, nothing),
    place: { kind: "rooms" },
  },
  {
    name: "rooms-member-empty",
    path: "/",
    api: apiFor(member, nothing),
    place: { kind: "rooms" },
  },
  {
    // 「音」を押して開く、効果音の並び
    name: "rooms-sounds",
    path: "/",
    api: apiFor(member),
    act: soundsOf("リビングのタブレット"),
  },
  {
    // 鳴らせた時（ボタンが跳ねて、紙ふぶき。下に知らせ）
    name: "rooms-sound-played",
    path: "/",
    api: apiFor(member, { "POST /api/sounds/effects/fanfare/play": { body: { played: 1 } } }),
    act: async (page) => {
      await soundsOf("リビングのタブレット")(page);
      await open("「ファンファーレ」を鳴らす")(page);
      await page.getByText("「リビングのタブレット」で「ファンファーレ」を鳴らしました").waitFor();
    },
  },
  {
    // 首振りできるカメラ（広い画面では、映像の右下に十字の台）。リビングのタブレットが呼べるので「リビング を呼ぶ」
    name: "camera-pan-tilt",
    path: "/",
    api: apiFor(member),
    ...LIVING_CAMERA,
  },
  {
    // いま映せないカメラ（首振りもできない）
    name: "camera-unavailable",
    path: "/",
    api: apiFor(member),
    ...openCamera(ROOM.kitchen, CAMERA.kitchen, "勝手口"),
  },
  { name: "people", path: "/", api: apiFor(member), place: { kind: "people" } },

  { name: "manage", path: "/", api: apiFor(admin), act: manage },
  // 部屋に画像を入れてある時（クライアントの「部屋」の一覧の行と、管理の部屋の見出しの右に、小さな四角で出る）
  { name: "rooms-photo", path: "/", api: apiFor(member, withRoomPhotos), place: { kind: "rooms" } },
  { name: "manage-photo", path: "/", api: apiFor(admin, withRoomPhotos), act: manage },
  { name: "manage-empty", path: "/", api: apiFor(admin, nothing), act: manage },
  { name: "home-member-large", path: "/", api: apiFor(member), textSize: "large" },
  { name: "settings-member-large", path: "/", api: apiFor(member), textSize: "large", act: manage },
  {
    // キオスクのホームの「いまの様子」を広げた所（続いている通話と、端末ごとの様子）
    name: "tablet-home-now-open",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/ongoing": { body: { calls: [kitchenTalksToKids] } } }),
    deviceToken: true,
    online: ONLINE_MORE,
    act: async (page) => {
      // 広い画面は、面を押して広げる。狭い画面には、面が無く、いちばん上の札を押すと、ダイアログが開く
      const tile = page.getByRole("heading", { name: "いまの様子" });
      if (await tile.isVisible()) {
        await tile.click();
        await page.getByRole("region", { name: "いまの様子（広げています）" }).waitFor();
      } else {
        await page.getByRole("button", { name: /^いまの様子：/ }).click();
        await page.getByRole("dialog", { name: "いまの様子" }).waitFor();
      }
    },
  },

  { name: "dialog-add-room", path: "/", api: apiFor(admin), act: manageThen("部屋を追加") },
  {
    name: "dialog-add-room-taken",
    path: "/",
    api: apiFor(admin, { "POST /api/rooms": error(409, "room_name_taken") }),
    act: async (page) => {
      await manageThen("部屋を追加")(page);
      await page.getByLabel("部屋の名前").fill("リビング");
      await page.getByRole("button", { name: "追加する" }).click();
    },
  },
  {
    name: "dialog-edit-room-in-use",
    path: "/",
    api: apiFor(admin),
    act: manageThen("部屋「リビング」を変更"),
  },
  {
    name: "dialog-edit-room",
    path: "/",
    api: apiFor(admin),
    act: manageThen("部屋「書斎」を変更"),
  },
  // LLM の接続先が入れてある時は、「部屋の画像」に「絵を作る」が出る
  {
    name: "dialog-edit-room-llm",
    path: "/",
    api: apiFor(admin, withLlm),
    act: manageThen("部屋「書斎」を変更"),
  },
  // 絵を作る所: 候補の格子（1 枚目が選んである）・作っている途中・できなかった時・選んで戻った所
  {
    name: "dialog-room-pictures",
    path: "/",
    api: apiFor(admin, withLlm),
    act: drawRoomPictures,
  },
  {
    name: "dialog-room-pictures-waiting",
    path: "/",
    api: apiFor(admin, { ...withLlm, "POST /api/llm/room-pictures": "hang" }),
    act: drawRoomPictures,
  },
  {
    name: "dialog-room-pictures-failed",
    path: "/",
    api: apiFor(admin, { ...withLlm, "POST /api/llm/room-pictures": error(502, "llm_failed") }),
    act: drawRoomPictures,
  },
  {
    name: "dialog-room-pictures-chosen",
    path: "/",
    api: apiFor(admin, withLlm),
    act: async (page) => {
      await drawRoomPictures(page);
      await page.getByRole("radio", { name: "候補 2" }).check();
      await open("これにする")(page);
      await page.getByRole("button", { name: "画像を外す" }).waitFor();
    },
  },
  {
    name: "dialog-delete-room",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await manageThen("部屋「書斎」を変更")(page);
      await open("この部屋を削除する")(page);
    },
  },
  // 「端末を追加」は、何を足すか（タブレットか、Home Assistant の機器か）を選ぶ所から始まる
  { name: "dialog-add-device", path: "/", api: apiFor(admin), act: manageThen("端末を追加") },
  { name: "dialog-add-tablet", path: "/", api: apiFor(admin), act: addTablet },
  {
    name: "dialog-add-device-wrong-code",
    path: "/",
    api: apiFor(admin, { "POST /api/pairing/approve": error(404, "pairing_not_found") }),
    act: async (page) => {
      await addTablet(page);
      await page.getByLabel("タブレットに出ている番号").fill("１２３ ４５６");
      await page.getByLabel("端末の名前").fill("書斎のタブレット");
      await page.getByLabel("置く部屋").selectOption({ label: "書斎" });
      await page.getByRole("button", { name: "登録する" }).click();
    },
  },
  {
    name: "dialog-add-device-invalid",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await addTablet(page);
      await page.getByRole("button", { name: "登録する" }).click();
    },
  },
  {
    name: "dialog-edit-device",
    path: "/",
    api: apiFor(admin),
    act: manageThen("端末「テレビの横」を変更"),
  },
  {
    name: "dialog-delete-device",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await manageThen("端末「テレビの横」を変更")(page);
      await open("この端末を削除する")(page);
    },
  },
  {
    name: "toast-room-added",
    path: "/",
    api: apiFor(admin, {
      "POST /api/rooms": {
        status: 201,
        body: { room: { id: ROOM.study, name: "書斎", imageVersion: null, createdAt: iso(0) } },
      },
    }),
    act: async (page) => {
      await manageThen("部屋を追加")(page);
      await page.getByLabel("部屋の名前").fill("書斎");
      await page.getByRole("button", { name: "追加する" }).click();
    },
  },

  {
    // クライアントのホームでは、サーバーとつながらない間、タブレットの行が「分からない」になる（呼べない）
    name: "home-connection-lost",
    path: "/",
    api: apiFor(admin),
    online: "down",
    act: (page) => page.getByText("分からない").filter({ visible: true }).first().waitFor(),
  },

  { name: "tablet-home", path: "/", api: apiFor(tablet), deviceToken: true, narrowKiosk: true },
  {
    // ニュースのフィードを選んだが、見出しが、まだ 1 つも届いていない時
    name: "tablet-home-news-empty",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/home/news": { body: { news: { ...news, items: [] } } },
    }),
    deviceToken: true,
  },
  // 写真が、まだ 1 枚も無い時（写真の面は、いまの色合いの絵と、札。`SHOOT_PALETTE` で色合いを替えて見る）。広げた所も
  {
    name: "tablet-home-no-photos",
    path: "/",
    api: apiFor(tablet, { "GET /api/home": { body: { home: { ...home, photos: [] } } } }),
    deviceToken: true,
  },
  {
    name: "tablet-home-no-photos-open",
    path: "/",
    api: apiFor(tablet, { "GET /api/home": { body: { home: { ...home, photos: [] } } } }),
    deviceToken: true,
    act: async (page) => {
      await page.getByRole("region", { name: "写真", exact: true }).click();
      await page.getByRole("region", { name: "写真（広げています）" }).waitFor();
    },
  },
  // クライアントの「設定」と、キオスクの「その他」（文字サイズ・画面の色・色合い）
  { name: "settings-member", path: "/", api: apiFor(member), act: go("設定") },
  { name: "more-tablet", path: "/", api: apiFor(tablet), deviceToken: true, act: go("その他") },
  {
    name: "tablet-home-large",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    textSize: "large",
  },
  {
    name: "tablet-home-connection-lost",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    online: "down",
    act: serverLost,
  },
  // タブレットの画面の部屋の面。ほかの部屋（キッチン）と、この端末のある部屋（リビング。この端末の行が先頭）
  {
    name: "tablet-rooms",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    place: { kind: "room", roomId: ROOM.kitchen },
  },
  {
    name: "tablet-rooms-here",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    narrowKiosk: true,
    place: LIVING,
  },
  // つながらない部屋を選んだ所（レールの行は、選んだ塗りつぶしの中でも、消えた灯りと「つながらない」）
  {
    name: "tablet-rooms-offline",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    place: { kind: "room", roomId: ROOM.kids },
  },
  // 部屋の多い家（レールの列だけが送れる。いちばん下の「その他」は動かない。長い名前は「…」）
  {
    name: "tablet-rail-many",
    path: "/",
    api: apiFor(tablet, { "GET /api/rooms": { body: { rooms: manyRooms } } }),
    deviceToken: true,
  },
  // タブレットの画面の部屋の面の、照明とスイッチの行（点いている・切れている・使えない）
  {
    name: "tablet-room-switches",
    path: "/",
    api: apiFor(tablet, withSwitches),
    deviceToken: true,
    place: LIVING,
  },
  {
    // api が Home Assistant につながっていない時（どれも「使えない」と、その訳）
    name: "tablet-room-switches-ha-off",
    path: "/",
    api: apiFor(tablet, withSwitchesHaOff),
    deviceToken: true,
    place: LIVING,
  },
  {
    // 照明だけの部屋（行が 1 つ）
    name: "tablet-room-light-only",
    path: "/",
    api: apiFor(tablet, withSwitches),
    deviceToken: true,
    place: { kind: "room", roomId: ROOM.study },
  },
  {
    // 押したが、HA が断った時（行の中に訳）
    name: "tablet-room-switch-failed",
    path: "/",
    api: apiFor(tablet, withSwitchFailing),
    deviceToken: true,
    place: LIVING,
    act: async (page) => {
      await open("「扇風機」を入れる")(page);
      await page.getByRole("alert").filter({ hasText: "操作できませんでした" }).waitFor();
    },
  },
  // タブレットの画面の「人」（クライアントと同じ、細い線の行）
  {
    name: "tablet-people",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    place: { kind: "people" },
  },
  // 文字サイズ「大」の、タブレットの部屋の面（行が下の段に回り、下の帯は、付けたままにしない）とカメラの面
  {
    name: "tablet-room-large",
    path: "/",
    api: apiFor(tablet, withSwitches),
    deviceToken: true,
    place: LIVING,
    textSize: "large",
  },
  {
    name: "tablet-camera-large",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    textSize: "large",
    ...LIVING_CAMERA,
  },
  // 端末の無い部屋（キオスクでは、追加する所は案内しない）
  {
    name: "tablet-room-empty",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    place: { kind: "room", roomId: ROOM.study },
  },

  {
    name: "pair",
    path: "/kiosk",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": { body: { status: "pending" } },
    }),
  },
  {
    name: "pair-large",
    path: "/kiosk",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": { body: { status: "pending" } },
    }),
    textSize: "large",
  },
  {
    // 登録できた時の、喜びの画面（少しすると、キオスクのホームに替わる）
    name: "pair-done",
    path: "/kiosk",
    api: {
      ...apiFor(null, {
        "POST /api/pairing": pairingStarted,
        "POST /api/pairing/claim": {
          body: { status: "approved", deviceToken: "preview-token", device: devices[0] },
        },
      }),
      // 端末トークンを受け取ったあとは、登録済みのタブレットとして答える
      "GET /api/me": (headers) => ({
        body: { principal: headers.authorization ? tablet : null },
      }),
    },
    act: (page) => page.getByRole("heading", { name: "登録できました" }).waitFor(),
  },
  {
    name: "pair-expired",
    path: "/kiosk",
    api: apiFor(null, {
      "POST /api/pairing": pairingStarted,
      "POST /api/pairing/claim": error(404, "pairing_not_found"),
    }),
  },
  {
    name: "pair-too-many",
    path: "/kiosk",
    api: apiFor(null, { "POST /api/pairing": error(429, "too_many_pairings") }),
  },
  {
    name: "pair-offline",
    path: "/kiosk",
    api: apiFor(null, { "POST /api/pairing": pairingStarted, "POST /api/pairing/claim": "abort" }),
  },

  // --- 通話 ---
  {
    name: "dialog-start-call",
    path: "/",
    api: apiFor(member),
    act: async (page) => {
      await startTogether(page);
      await page.getByRole("checkbox", { name: "リビング" }).check();
    },
  },
  {
    // キオスクの「放送・まとめて呼ぶ」（部屋の絵と表札の札）
    name: "dialog-start-call-tablet",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    online: ONLINE_MORE,
    act: startTogether,
  },
  {
    name: "home-call-refused",
    path: "/",
    api: apiFor(member, { "POST /api/calls": error(409, "nobody_reachable") }),
    act: async (page) => {
      await callTablet("キッチンのタブレット")(page);
      await page.getByRole("alert").waitFor();
    },
  },
  {
    name: "call-incoming",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/current": { body: { call: kitchenCallsLiving } } }),
    deviceToken: true,
    online: ONLINE_MORE,
    push: [callMessage(kitchenCallsLiving)],
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    name: "call-incoming-from-user",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/current": { body: { call: memberCallsTwo } } }),
    deviceToken: true,
    push: [callMessage(memberCallsTwo)],
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    // 人（クライアント）が呼ばれた。のれんは出さない
    name: "call-incoming-to-user",
    path: "/",
    api: apiFor(member, { "GET /api/calls/current": { body: { call: kitchenCallsMember } } }),
    push: [callMessage(kitchenCallsMember)],
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    name: "call-talking-user",
    path: "/",
    api: apiFor(member, {
      "GET /api/calls/current": { body: { call: kitchenCallsMember } },
      [ANSWER]: joined(kitchenTalksToMember, {
        remotes: [{ id: PARTY.kitchen, speaking: true }],
      }),
    }),
    push: [callMessage(kitchenCallsMember)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-incoming-large",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/current": { body: { call: kitchenCallsLiving } } }),
    deviceToken: true,
    online: ONLINE_MORE,
    push: [callMessage(kitchenCallsLiving)],
    textSize: "large",
    act: (page) => page.getByRole("button", { name: "出る" }).waitFor(),
  },
  {
    name: "call-joining",
    path: "/",
    // 「出る」の返事が来ないままにして、つないでいる途中を撮る
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: "hang",
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByText("と、つないでいます").waitFor();
    },
  },
  {
    name: "call-outgoing",
    path: "/",
    api: apiFor(member, { "POST /api/calls": joined(memberCallsLiving, {}, true, 201) }),
    act: async (page) => {
      await callTablet("リビングのタブレット")(page);
      await page.getByRole("button", { name: "やめる" }).waitFor();
    },
  },
  {
    name: "call-outgoing-group",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({
          caller: { who: "member" },
          callees: [{ who: "living" }, { who: "kitchen", state: "declined" }, { who: "kids" }],
        }),
        {},
        true,
        201,
      ),
    }),
    online: ONLINE_MORE,
    act: async (page) => {
      await startTogether(page);
      await page.getByRole("radio", { name: /^通話する/ }).check();
      await page.getByRole("checkbox", { name: /^家じゅう/ }).check();
      await page.getByRole("button", { name: "呼び出す", exact: true }).click();
      await page.getByRole("dialog", { name: /呼び出しています/ }).waitFor();
    },
  },
  {
    name: "call-talking",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({ caller: { who: "member" }, callees: [{ who: "living", state: "joined" }] }),
        { remotes: [{ id: PARTY.living, speaking: true }] },
        true,
        201,
      ),
    }),
    act: async (page) => {
      await callTablet("リビングのタブレット")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-talking-tablet",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, {
        remotes: [{ id: PARTY.kitchen, speaking: true }],
      }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-talking-tablet-large",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, { remotes: [{ id: PARTY.kitchen }], speaking: true }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    textSize: "large",
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
    },
  },
  {
    name: "call-talking-group",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({
          caller: { who: "member" },
          callees: [
            { who: "living", state: "joined" },
            { who: "kitchen", state: "joined" },
            { who: "kids" },
          ],
        }),
        {
          remotes: [
            { id: PARTY.living, speaking: true },
            { id: PARTY.kitchen, camera: false, mic: false },
          ],
        },
        true,
        201,
      ),
    }),
    online: ONLINE_MORE,
    act: async (page) => {
      // 何台かとの通話は、「放送・まとめて呼ぶ」から
      await startTogether(page);
      await page.getByRole("radio", { name: /^通話する/ }).check();
      await page.getByRole("checkbox", { name: /^家じゅう/ }).check();
      await page.getByRole("button", { name: "呼び出す", exact: true }).click();
      await page.getByRole("button", { name: "切る", exact: true }).waitFor();
      await page.getByRole("button", { name: "マイクを止める" }).click();
    },
  },
  {
    name: "call-auto-answered",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLivingAuto } },
      [ANSWER]: joined(kitchenTalksToLiving, { remotes: [{ id: PARTY.kitchen }] }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLivingAuto)],
    act: (page) => page.getByRole("button", { name: "切る", exact: true }).waitFor(),
  },
  {
    name: "call-trouble",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, {
        remotes: [{ id: PARTY.kitchen }],
        link: "reconnecting",
        audioBlocked: true,
        camera: "unavailable",
      }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "音を出す" }).waitFor();
    },
  },
  {
    name: "call-broadcasting",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({
          kind: "broadcast",
          caller: { who: "member" },
          callees: [
            { who: "living", state: "joined", autoJoin: true },
            { who: "kitchen", autoJoin: true },
          ],
        }),
        {},
        true,
        201,
      ),
    }),
    act: async (page) => {
      await startTogether(page);
      await page.getByRole("checkbox", { name: /^家じゅう/ }).check();
      await open("放送を始める")(page);
      await page.getByRole("button", { name: "放送を終える" }).waitFor();
    },
  },
  {
    name: "call-listening",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenStartsBroadcast } },
      [ANSWER]: joined(
        kitchenBroadcasts,
        { remotes: [{ id: PARTY.kitchen, speaking: true }] },
        false,
      ),
    }),
    deviceToken: true,
    push: [callMessage(kitchenStartsBroadcast)],
    act: (page) => page.getByRole("button", { name: "聞くのをやめる" }).waitFor(),
  },
  {
    name: "call-ended",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    push: [
      callMessage(kitchenCallsLiving),
      callMessage(
        callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }], ended: "cancelled" }),
      ),
    ],
    act: (page) => page.getByRole("button", { name: "閉じる" }).waitFor(),
  },
  {
    name: "call-ended-failed",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    push: [
      callMessage(kitchenCallsLiving),
      callMessage(
        callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }], ended: "failed" }),
      ),
    ],
    act: (page) => page.getByRole("button", { name: "閉じる" }).waitFor(),
  },

  // カメラの面（「camera-pan-tilt」「camera-unavailable」は、上の部屋の場面の並び）
  {
    // 文字サイズ「大」でも、映像・十字の台・黄のボタンが 1 画面に収まる
    name: "camera-large",
    path: "/",
    api: apiFor(member),
    textSize: "large",
    ...LIVING_CAMERA,
  },
  {
    // リビングのタブレットで、リビングのカメラを開く。ほかのタブレット（テレビの横）はつながっていないので、
    // 部屋は呼べず、黄のボタンは「ほかの部屋に知らせる」
    name: "camera-tablet",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    ...LIVING_CAMERA,
  },
  {
    // 大きく映す（見出しを外し、映像を、見えている広さいっぱいに）。狭い画面には「大きく映す」が無いので、ふつうの形のまま
    name: "camera-wide",
    path: "/",
    api: apiFor(member),
    place: LIVING_CAMERA.place,
    act: widenCamera,
  },
  {
    // キオスク（横に置いたタブレット）で、大きく映す。縦に置いた時は、広げても大きくならないので、ふつうの形のまま
    name: "camera-tablet-wide",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    place: LIVING_CAMERA.place,
    act: widenCamera,
  },
  {
    // 首振りの途中（HA の返事を待っている）。押した矢印だけが明るく、ほかは押せない
    name: "camera-moving",
    path: "/",
    api: apiFor(member, { [`POST /api/cameras/${CAMERA.living}/pan-tilt`]: "hang" }),
    place: LIVING_CAMERA.place,
    act: async (page) => {
      await LIVING_CAMERA.act(page);
      await open("右へ向ける")(page);
    },
  },
  {
    // HA がカメラを動かせなかった時は、下の段に、そのことを言う
    name: "camera-move-failed",
    path: "/",
    api: apiFor(member, {
      [`POST /api/cameras/${CAMERA.living}/pan-tilt`]: error(502, "camera_pan_tilt_failed"),
    }),
    place: LIVING_CAMERA.place,
    act: async (page) => {
      await LIVING_CAMERA.act(page);
      await open("右へ向ける")(page);
      await page.getByRole("alert").waitFor();
    },
  },
  {
    // カメラにつないでいる途中（絵が浮き沈みし、点が跳ねる）
    name: "camera-connecting",
    path: "/",
    api: apiFor(member),
    place: LIVING_CAMERA.place,
    act: reconnectCamera("hang"),
  },
  {
    // つなげなかった（HA が映像を出せなかった）。訳と「もう一度」
    name: "camera-failed",
    path: "/",
    api: apiFor(member),
    place: LIVING_CAMERA.place,
    act: async (page) => {
      await reconnectCamera(error(502, "camera_stream_failed"))(page);
      await page.getByRole("button", { name: "もう一度" }).waitFor();
    },
  },

  // --- 人・管理・入口（W5） ---
  {
    // 誰も開いていない時
    name: "people-empty",
    path: "/",
    api: apiFor(member, { "GET /api/users": { body: { users: [people[2]] } } }),
    place: { kind: "people" },
  },
  {
    // 呼べる人が 1 人だけ（その人の「呼ぶ」が、はちみつ色）
    name: "people-one",
    path: "/",
    api: apiFor(member, { "GET /api/users": { body: { users: [people[1], people[2]] } } }),
    place: { kind: "people" },
  },
  {
    // 通話の途中の人は、呼べない訳を言う
    name: "people-in-call",
    path: "/",
    api: apiFor(admin, { "GET /api/calls/ongoing": { body: { calls: [memberCallsLiving] } } }),
    place: { kind: "people" },
  },
  {
    name: "people-large",
    path: "/",
    api: apiFor(member),
    place: { kind: "people" },
    textSize: "large",
  },
  {
    name: "manage-large",
    path: "/",
    api: apiFor(admin),
    place: { kind: "settings" },
    textSize: "large",
  },
  {
    // Home Assistant の機器を置く: カメラ・照明とスイッチ・置けない機器が、1 つの一覧に並ぶ
    name: "dialog-add-ha",
    path: "/",
    api: apiFor(admin, {
      "GET /api/cameras/sources": { body: cameraSources },
      "GET /api/switches/sources": { body: switchSources },
    }),
    act: addFromHomeAssistant,
  },
  {
    // 照明を選んだ所（欄の名前が「照明の名前」になり、名前の候補が出る）
    name: "dialog-add-ha-light",
    path: "/",
    api: apiFor(admin, {
      "GET /api/cameras/sources": { body: cameraSources },
      "GET /api/switches/sources": { body: switchSources },
    }),
    act: async (page) => {
      await addFromHomeAssistant(page);
      await page.getByRole("radio", { name: "寝室の照明", exact: true }).check();
      await page.getByLabel("置く部屋").selectOption({ label: "書斎" });
    },
  },
  {
    // 何も選ばずに「登録する」を押した所（欄ごとの訳）
    name: "dialog-add-ha-invalid",
    path: "/",
    api: apiFor(admin, {
      "GET /api/cameras/sources": { body: cameraSources },
      "GET /api/switches/sources": { body: switchSources },
    }),
    act: async (page) => {
      await addFromHomeAssistant(page);
      await open("登録する")(page);
    },
  },
  {
    // 管理の部屋の升に、照明とスイッチの行
    name: "manage-switches",
    path: "/",
    api: apiFor(admin, withSwitches),
    act: manage,
  },
  {
    name: "dialog-edit-switch",
    path: "/",
    api: apiFor(admin, withSwitches),
    act: manageThen("照明「リビングの照明」を変更"),
  },
  {
    name: "dialog-delete-switch",
    path: "/",
    api: apiFor(admin, withSwitches),
    act: async (page) => {
      await manageThen("スイッチ「扇風機」を変更")(page);
      await open("このスイッチを削除する")(page);
    },
  },
  {
    // 天気・ニュース: Home Assistant にある天気から選ぶ
    name: "dialog-home-settings",
    path: "/",
    api: apiFor(admin, { "GET /api/home/weather/sources": { body: weatherSources } }),
    act: manageThen("天気・ニュース"),
  },
  {
    // HA に、天気がまだ無い時
    name: "dialog-home-settings-no-weather",
    path: "/",
    api: apiFor(admin, {
      "GET /api/home/weather/sources": {
        body: { homeAssistant: "connected", sources: [] },
      },
    }),
    act: manageThen("天気・ニュース"),
  },
  {
    // HA に、ニュースのフィードがまだ無い時（選んであった物は、札だけ残る）
    name: "dialog-home-settings-no-feeds",
    path: "/",
    api: apiFor(admin, {
      "GET /api/home/weather/sources": { body: weatherSources },
      "GET /api/home/news/sources": { body: { homeAssistant: "connected", sources: [] } },
    }),
    act: manageThen("天気・ニュース"),
  },
  {
    // 選んである天気（weather.tokyo）と、フィードの 1 つ（event.science_news）が、HA から消えた時
    name: "dialog-home-settings-missing",
    path: "/",
    api: apiFor(admin, {
      "GET /api/home/weather/sources": {
        body: {
          homeAssistant: "connected",
          sources: weatherSources.sources.filter((source) => source.id !== "weather.tokyo"),
        },
      },
      "GET /api/home/news/sources": {
        body: {
          homeAssistant: "connected",
          sources: newsSources.sources.filter((source) => source.id !== "event.science_news"),
        },
      },
    }),
    act: manageThen("天気・ニュース"),
  },
  {
    // HA に届かない時
    name: "dialog-home-settings-unreachable",
    path: "/",
    api: apiFor(admin, {
      "GET /api/home/weather/sources": {
        body: { homeAssistant: "unreachable", sources: weatherSources.sources },
      },
      "GET /api/home/news/sources": {
        body: { homeAssistant: "unreachable", sources: newsSources.sources },
      },
    }),
    act: manageThen("天気・ニュース"),
  },
  {
    name: "dialog-edit-quake",
    path: "/",
    api: apiFor(admin),
    act: manageThen("地震の知らせを決める"),
  },
  {
    // 管理のダイアログ（クライアントは、細い線の形）
    name: "dialog-home-layout",
    path: "/",
    api: apiFor(admin),
    act: manageThen("配置を変える"),
  },
  // LLM の接続先が入れてある時は、頭の一言の右に「配置の案を作る」が出る
  {
    name: "dialog-home-layout-llm",
    path: "/",
    api: apiFor(admin, withLlm),
    act: manageThen("配置を変える"),
  },
  // 配置の案を作る所: 案の並び（1 つ目が選んである）・作っている途中・できなかった時・選んで盤に戻った所
  {
    name: "dialog-home-layout-proposals",
    path: "/",
    api: apiFor(admin, withLlm),
    act: proposeLayouts,
  },
  {
    name: "dialog-home-layout-proposals-waiting",
    path: "/",
    api: apiFor(admin, { ...withLlm, "POST /api/llm/home-layouts": "hang" }),
    act: proposeLayouts,
  },
  {
    name: "dialog-home-layout-proposals-failed",
    path: "/",
    api: apiFor(admin, { ...withLlm, "POST /api/llm/home-layouts": error(502, "llm_failed") }),
    act: proposeLayouts,
  },
  {
    name: "dialog-home-layout-proposals-chosen",
    path: "/",
    api: apiFor(admin, withLlm),
    act: async (page) => {
      await proposeLayouts(page);
      await page.getByRole("radio", { name: "案 3" }).check();
      await open("これにする")(page);
      await page.getByRole("dialog", { name: "キオスクのホームの配置" }).waitFor();
    },
  },
  {
    name: "dialog-home-photos",
    path: "/",
    api: apiFor(admin),
    act: manageThen("写真を入れる"),
  },
  {
    // 「選んで削除」で、1 枚を選んだ所
    name: "dialog-home-photos-selecting",
    path: "/",
    api: apiFor(admin),
    act: async (page) => {
      await manageThen("写真を入れる")(page);
      await open("選んで削除")(page);
      await open("写真 1")(page);
    },
  },
  {
    name: "dialog-sounds",
    path: "/",
    api: apiFor(admin),
    act: manageThen("音を変える"),
  },
  {
    name: "dialog-sound-effects",
    path: "/",
    api: apiFor(admin),
    act: manageThen("効果音を入れる"),
  },
  {
    name: "dialog-edit-camera",
    path: "/",
    api: apiFor(admin, { "GET /api/cameras/sources": { body: cameraSources } }),
    act: manageThen("カメラ「リビングのカメラ」を変更"),
  },
  {
    // 地震情報（タブレットに届いた本物）。中身を押し下げて、上に出る
    name: "quake-banner",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    push: [
      {
        type: "alert",
        alert: {
          kind: "quake",
          id: "preview-quake",
          occurredAt: iso(4 * MIN),
          hypocenter: "千葉県北西部",
          magnitude: 4.6,
          maxScale: 40,
          localScale: 30,
          localName: "東京",
          tsunami: "none",
        },
      },
    ],
    act: (page) => page.getByRole("status").filter({ hasText: "地震情報" }).waitFor(),
  },
  {
    // 緊急地震速報（画面いっぱい）。この家の地域に「ここ」
    name: "quake-eew",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    push: [
      {
        type: "alert",
        alert: {
          kind: "eew",
          id: "preview-eew",
          eventId: "preview-eew",
          cancelled: false,
          issuedAt: iso(0),
          hypocenter: "千葉県北西部",
          areas: [
            { name: "東京都23区", scaleFrom: 45, scaleTo: 50, mine: true },
            { name: "千葉県北西部", scaleFrom: 50, scaleTo: 55, mine: false },
            { name: "埼玉県南部", scaleFrom: 40, scaleTo: 45, mine: false },
            { name: "神奈川県東部", scaleFrom: 40, scaleTo: 45, mine: false },
          ],
        },
      },
    ],
    act: (page) => page.getByRole("alertdialog").waitFor(),
  },
  // ホーム: 通話が続いている時（タブレットは「いまの様子」の面の中、クライアントは、いちばん上の「いまの通話」）
  {
    name: "tablet-home-call",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/ongoing": { body: { calls: [kitchenTalksToKids] } } }),
    deviceToken: true,
    online: ONLINE_MORE,
  },
  {
    name: "home-member-call",
    path: "/",
    api: apiFor(member, { "GET /api/calls/ongoing": { body: { calls: [kitchenTalksToKids] } } }),
    online: ONLINE_MORE,
  },
  // クライアントのホームの下の方（つながっている人と「放送・まとめて呼ぶ」）
  {
    name: "home-member-lower",
    path: "/",
    api: apiFor(member),
    act: async (page) => {
      await page.getByRole("button", { name: "放送・まとめて呼ぶ" }).scrollIntoViewIfNeeded();
    },
  },
  // キオスクのホームの面を広げた所（時計・天気予報）
  {
    name: "home-open-clock",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    act: async (page) => {
      await page.getByRole("region", { name: "時計", exact: true }).click();
      await page.getByRole("region", { name: "時計（広げています）" }).waitFor();
    },
  },
  {
    name: "home-open-weather",
    path: "/",
    api: apiFor(tablet),
    deviceToken: true,
    act: async (page) => {
      await page.getByRole("region", { name: "天気予報", exact: true }).click();
      await page.getByRole("region", { name: "天気予報（広げています）" }).waitFor();
    },
  },

  // --- 通話の終わり（W4） ---
  {
    // 話したあとで、相手が切った（映像の部屋が閉じ、サーバーに確かめると、通話はもう無い）。
    // 誰と・どれだけ話したかと、「もう一度呼ぶ」
    name: "call-ended-talked",
    path: "/",
    api: apiFor(member, {
      "POST /api/calls": joined(
        callOf({ caller: { who: "member" }, callees: [{ who: "living", state: "joined" }] }),
        { remotes: [{ id: PARTY.living }], closeAfter: 2_500 },
        true,
        201,
      ),
    }),
    act: async (page) => {
      await callTablet("リビングのタブレット")(page);
      await page.getByRole("button", { name: "もう一度呼ぶ" }).waitFor();
    },
  },
  {
    // 出て話している途中で、接続が切れた（サーバーは、まだ続いていると言う）。受けた側なので「かけ直す」
    name: "call-ended-lost",
    path: "/",
    api: apiFor(tablet, {
      "GET /api/calls/current": { body: { call: kitchenCallsLiving } },
      [ANSWER]: joined(kitchenTalksToLiving, {
        remotes: [{ id: PARTY.kitchen }],
        closeAfter: 2_500,
      }),
    }),
    deviceToken: true,
    push: [callMessage(kitchenCallsLiving)],
    act: async (page) => {
      await open("出る")(page);
      await page.getByRole("button", { name: "かけ直す" }).waitFor();
    },
  },
  {
    // 「かけ直す」を押したが、相手がつながらなかった
    name: "call-refused",
    path: "/",
    api: apiFor(tablet, { "POST /api/calls": error(409, "nobody_reachable") }),
    deviceToken: true,
    push: [
      callMessage(kitchenCallsLiving),
      callMessage(
        callOf({ caller: { who: "kitchen" }, callees: [{ who: "living" }], ended: "cancelled" }),
      ),
    ],
    act: async (page) => {
      await open("かけ直す")(page);
      await page.getByText("呼び出せませんでした").waitFor();
    },
  },
  {
    // 出られなかった呼び出し（不在着信）が、ホームのいちばん上に出る
    name: "home-missed",
    path: "/",
    api: apiFor(tablet, { "GET /api/calls/missed": { body: { calls: missedCalls } } }),
    deviceToken: true,
  },
  {
    name: "home-member-missed",
    path: "/",
    api: apiFor(member, { "GET /api/calls/missed": { body: { calls: missedCalls.slice(0, 1) } } }),
  },
  {
    // 車を見張っている家: クライアントのホームの下に「家の様子」（車は、ある）
    name: "home-member-car",
    path: "/",
    api: apiFor(member, withCar),
  },
  {
    // 管理の「車」の段（車は、ない）
    name: "manage-car",
    path: "/",
    api: apiFor(admin, {
      ...withCar,
      "GET /api/car": { body: { car: { ...carNow, state: "away", since: iso(26 * HOUR) } } },
    }),
    act: manage,
  },
  {
    // 車を見るカメラ: カメラと範囲を決め、見本を覚えさせてある
    name: "dialog-car",
    path: "/",
    api: apiFor(admin, withCar),
    act: manageThen("車を見るカメラ"),
  },
  {
    // 車を見るカメラ: まだ、カメラを選んでいない
    name: "dialog-car-new",
    path: "/",
    api: apiFor(admin, {
      "GET /api/car": {
        body: {
          car: { ...carNow, watching: false, state: "unknown", since: null, checkedAt: null },
        },
      },
      "GET /api/car/watch": {
        body: {
          watch: {
            cameraId: null,
            region: null,
            references: [],
            lastCheck: null,
            modelName: "dinov3",
          },
        },
      },
    }),
    act: manageThen("車を見るカメラ"),
  },
  {
    // 車を見るカメラ: カメラを替えた所（「決める」と、見本が消える知らせ）
    name: "dialog-car-changed",
    path: "/",
    api: apiFor(admin, withCar),
    act: async (page) => {
      await manageThen("車を見るカメラ")(page);
      await page
        .getByRole("combobox", { name: "見るカメラ" })
        .selectOption({ label: "キッチン・勝手口" });
      await page.getByRole("button", { name: "決める", exact: true }).waitFor();
    },
  },
  {
    // キオスクのホーム: 「いまの様子」の升に、車の 1 行
    name: "home-car",
    path: "/",
    api: apiFor(tablet, withCar),
    deviceToken: true,
  },
];

// --- 撮る ---

async function answer(route: Route, api: Api) {
  const request = route.request();
  const key = `${request.method()} ${new URL(request.url()).pathname}`;
  const found = api[key];
  const reply = typeof found === "function" ? found(request.headers()) : found;
  if (reply === "abort") return route.abort("connectionrefused");
  if (reply === "hang") return;
  if (reply === undefined) {
    return route.fulfill({ status: 404, json: { error: { code: "not_found", message: key } } });
  }
  if (reply.body === undefined) return route.fulfill({ status: reply.status ?? 204 });
  if (reply.contentType !== undefined) {
    return route.fulfill({
      status: reply.status ?? 200,
      contentType: reply.contentType,
      body: String(reply.body),
    });
  }
  return route.fulfill({ status: reply.status ?? 200, json: reply.body });
}

async function shoot(
  context: BrowserContext,
  scene: Scene,
  file: string,
  inspect: boolean,
): Promise<Inspection | null> {
  const page = await context.newPage();
  await page.route("**/api/**", (route) => answer(route, scene.api));
  await page.routeWebSocket("**/api/realtime/ws**", (ws) => {
    const online = scene.online ?? ONLINE;
    if (online === "down") return ws.close();
    ws.onMessage((message) => {
      if (message === '{"type":"ping"}') ws.send('{"type":"pong"}');
    });
    ws.send(
      JSON.stringify({ type: "hello", onlineDeviceIds: online, onlineUserIds: ONLINE_PEOPLE }),
    );
    for (const message of scene.push ?? []) ws.send(JSON.stringify(message));
  });
  // 文字サイズと端末トークンは、ブラウザが覚えている（src/ui/TextSize.tsx・src/device-token.ts と同じ鍵）。
  // 前の画面のものを持ち越さない
  await page.addInitScript(
    ({ size, device, place, palette }) => {
      if (size) localStorage.setItem("comu.textSize", size);
      else localStorage.removeItem("comu.textSize");
      if (device) localStorage.setItem("comu.deviceToken", "preview-token");
      else localStorage.removeItem("comu.deviceToken");
      // 画面の色は「自動」（撮る時の明暗に従う）
      localStorage.removeItem("comu.theme");
      if (palette) localStorage.setItem("comu.palette", palette);
      else localStorage.removeItem("comu.palette");
      if (place) sessionStorage.setItem("comu.place", JSON.stringify(place));
      else sessionStorage.removeItem("comu.place");
    },
    {
      size: scene.textSize,
      device: scene.deviceToken === true,
      place: scene.place,
      palette: process.env.SHOOT_PALETTE,
    },
  );
  await page.addInitScript(fakeCameraFeed);
  await page.goto(ORIGIN + scene.path);
  await page.waitForLoadState("networkidle");
  await scene.act?.(page);
  for (let i = 0; i < FRAMES; i++) {
    await page.screenshot({ path: file.replace(/\.png$/, `.f${i}.png`) });
    await page.waitForTimeout(110);
  }
  // 出てくる時の動きが終わるのを待つ
  await page.waitForTimeout(600);
  // ガラスが描かれるのを待つ（描かれる前は、CSS だけの形が出ている。WebGL2 が無い時は、待たずに進む）
  if (!process.env.SHOOT_NO_GL) {
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll("[data-glass-host]")].every((host) =>
            host.hasAttribute("data-glass-ready"),
          ),
        null,
        { timeout: 4_000 },
      )
      .catch(() => {});
    await page.waitForTimeout(250);
  }
  if (WAIT > 0) await page.waitForTimeout(WAIT);
  // 通話とカメラの映像（作りもの）は、最初の 1 枚が出るまで少しかかる
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll("video")].every(
          (video) => video.videoWidth > 0 && video.currentTime > 0,
        ),
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  // WebRTC で受けた映像（カメラ）は、写真を 1 度撮るまで、黒く写る。捨てる 1 枚を、先に撮っておく
  if ((await page.locator("video").count()) > 0) {
    await page.screenshot();
    await page.waitForTimeout(200);
  }
  await page.screenshot({ path: file });
  // 崩れを測る（配置は、明るい時も暗い時も同じなので、片方だけ）
  const inspection = inspect
    ? await page.evaluate(inspectLayout, { minTouch: 48, minFont: 15 })
    : null;
  // 送った先（下に隠れている所）も撮る。送るのは、開いているダイアログの中身か、画面の中身（main）。
  // 送れる所が中に無ければ、ページの全体を送る（クライアントは、ふつうのページのように、全体が送れる）
  for (let n = 2; n <= SCROLL_PAGES; n++) {
    const moved = await page.evaluate(() => {
      const top = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document;
      const scroller = [...top.querySelectorAll("*")]
        .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY))
        .filter((el) => el.scrollHeight > el.clientHeight + 8)
        .sort((a, b) => b.clientHeight - a.clientHeight)[0];
      if (!scroller) {
        if (top !== document) return false;
        const from = window.scrollY;
        window.scrollTo(0, from + window.innerHeight * 0.85);
        return window.scrollY > from + 4;
      }
      const before = scroller.scrollTop;
      scroller.scrollTop = before + scroller.clientHeight * 0.85;
      return scroller.scrollTop > before + 4;
    });
    if (!moved) break;
    await page.waitForTimeout(250);
    await page.screenshot({ path: file.replace(/\.png$/, `.p${n}.png`) });
  }
  await page.close();
  return inspection;
}

/** キオスク（登録済みのタブレット）の場面か。登録の番号の画面（端末トークンが無い）は、入らない。 */
const kioskScene = (scene: Scene) => scene.deviceToken === true;
/** その場面を、その大きさで撮るか。キオスクは、壁のタブレットの大きさだけ。ほかは、縦置きのタブレットでは撮らない。 */
function shotAt(scene: Scene, size: Size): boolean {
  if (kioskScene(scene)) return !NARROW.includes(size) || scene.narrowKiosk === true;
  return size !== "portrait" || scene.path.startsWith("/kiosk");
}

const filters = process.argv.slice(2);
const scenes = SCENES.filter(
  (scene) => filters.length === 0 || filters.some((f) => scene.name.includes(f)),
);

await mkdir(SHOTS, { recursive: true });
const server = await createServer({
  root: WEB,
  logLevel: "warn",
  // 開発の入口（Caddy・8443）を通さないので、HMR の接続先もこのポートにする
  server: { host: "127.0.0.1", port: PORT, strictPort: true, ws: { clientPort: PORT } },
});
await server.listen();
// カメラの映像（camera-feed.ts）は、ページの中で WebRTC をつなぐ。コンテナの中では、端末の IP を
// mDNS の名前で隠すと、つながらない
// ガラス（Liquid Glass。src/liquid-glass/）は WebGL2 で描く。コンテナには GPU が無いので、ソフトウェアの描画（SwiftShader）を使う。
// `SHOOT_NO_GL=1` は、WebGL2 の無い端末の見た目（ライブラリが出す、CSS だけの形）を撮る
const GL = process.env.SHOOT_NO_GL
  ? ["--disable-gpu", "--disable-webgl", "--disable-webgl2"]
  : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({
  args: ["--disable-features=WebRtcHideLocalIpsWithMdns", ...GL],
});
const inspections: ({ scene: string; size: Size } & Inspection)[] = [];
try {
  // 大きさ × 明暗 の組ごとに、並べて撮る
  const variants = SIZES.flatMap((size) =>
    SCHEMES.map((colorScheme) => ({ size, viewport: VIEWPORTS[size], colorScheme })),
  );
  await Promise.all(
    variants.map(async ({ size, viewport, colorScheme }) => {
      const context = await browser.newContext({
        viewport,
        colorScheme,
        locale: "ja-JP",
        deviceScaleFactor: NARROW.includes(size) ? 2 : 1,
        hasTouch: size !== "desktop",
      });
      for (const scene of scenes) {
        if (!shotAt(scene, size)) continue;
        const file = join(SHOTS, `${scene.name}.${size}.${colorScheme}.png`);
        // スマホの幅のキオスクは、枠ごと横に送る形（はみ出すのが、決めた形）なので、崩れは数えない
        const inspected = colorScheme === "light" && !(kioskScene(scene) && NARROW.includes(size));
        try {
          const inspection = await shoot(context, scene, file, inspected);
          if (inspection) inspections.push({ scene: scene.name, size, ...inspection });
        } catch (cause) {
          console.error(`撮れなかった: ${scene.name} (${size}, ${colorScheme})`, cause);
          process.exitCode = 1;
        }
      }
      await context.close();
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
console.log(`${scenes.length} 画面 × ${SIZES.length} × ${SCHEMES.length} → ${SHOTS}`);

// --- 崩れを並べる（画面ごと・大きさごと） ---
inspections.sort(
  (a, b) => a.scene.localeCompare(b.scene) || SIZES.indexOf(a.size) - SIZES.indexOf(b.size),
);
await Bun.write(join(SHOTS, "inspect.json"), JSON.stringify(inspections, null, 2));
let broken = 0;
let hints = 0;
for (const { scene, size, findings } of inspections) {
  if (findings.length === 0) continue;
  console.log(`\n${scene}（${size}）`);
  for (const finding of findings) {
    if (finding.level === "崩れ") broken++;
    else hints++;
    console.log(`  ${finding.level} ${finding.kind}: ${finding.where} ${finding.note}`);
  }
}
console.log(`\n崩れ ${broken} 件・気配 ${hints} 件（${join(SHOTS, "inspect.json")}）`);
