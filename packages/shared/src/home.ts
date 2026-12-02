import { z } from "zod";
import { homeAssistantStatusSchema } from "./cameras";

/**
 * ホームの画面（スマートホームのトップ画面）に置ける物。家じゅうで同じ配置になる。
 * - `clock`: 時計と日付
 * - `weather`: 天気予報（管理者が、Home Assistant にある天気の出どころを選んでから出る）
 * - `news`: ニュースの見出し（管理者が出どころを選んでから出る）
 * - `photos`: 写真立て（管理者が入れた写真が、順に出る）
 * - `now`: いまの様子（誰がどことつないでいるか・端末がつながっているか）
 */
export const HOME_WIDGET_KINDS = ["clock", "weather", "news", "photos", "now"] as const;
export const homeWidgetKindSchema = z.enum(HOME_WIDGET_KINDS);
export type HomeWidgetKind = z.infer<typeof homeWidgetKindSchema>;

/** ホームの画面の、ます目の数。置く物は、このます目に合わせて置く（画面の広さに合わせて、ますが伸び縮みする）。 */
export const HOME_GRID = { columns: 12, rows: 8 } as const;

/** 置く物ごとの、いちばん小さい大きさ（ます）。これより小さいと、中身が読めない。 */
export const HOME_WIDGET_MIN: Record<HomeWidgetKind, { w: number; h: number }> = {
  clock: { w: 3, h: 2 },
  weather: { w: 3, h: 2 },
  news: { w: 3, h: 2 },
  photos: { w: 2, h: 2 },
  now: { w: 3, h: 3 },
};

/** 置いてある物 1 つ。`x`・`y` は左上のます（0 から）、`w`・`h` は幅と高さ（ます）。 */
export const homeWidgetSchema = z.object({
  kind: homeWidgetKindSchema,
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
});
export type HomeWidget = z.infer<typeof homeWidgetSchema>;

export type HomeLayoutProblem = "duplicate" | "out_of_grid" | "too_small" | "overlap";

/** 2 つの物が重なっているか。 */
export function homeWidgetsOverlap(a: HomeWidget, b: HomeWidget): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * 配置の、よくない所。無ければ null。
 * 同じ物は 1 つまで・ます目からはみ出さない・小さすぎない・重ならない。
 */
export function homeLayoutProblem(layout: readonly HomeWidget[]): HomeLayoutProblem | null {
  const seen = new Set<HomeWidgetKind>();
  for (const widget of layout) {
    if (seen.has(widget.kind)) return "duplicate";
    seen.add(widget.kind);
    if (widget.x + widget.w > HOME_GRID.columns || widget.y + widget.h > HOME_GRID.rows) {
      return "out_of_grid";
    }
    const min = HOME_WIDGET_MIN[widget.kind];
    if (widget.w < min.w || widget.h < min.h) return "too_small";
  }
  for (const [index, a] of layout.entries()) {
    for (const b of layout.slice(index + 1)) {
      if (homeWidgetsOverlap(a, b)) return "overlap";
    }
  }
  return null;
}

/** ホームの配置（置いてある物の並び）。置いていない物は、入れない。 */
export const homeLayoutSchema = z
  .array(homeWidgetSchema)
  .max(HOME_WIDGET_KINDS.length)
  .refine((layout) => homeLayoutProblem(layout) === null, {
    message: "重なっている・はみ出している・小さすぎる物がある",
  });
export type HomeLayout = z.infer<typeof homeLayoutSchema>;

/** 初めの配置。左に時計と天気、中に写真とニュース、右に「いまの様子」。 */
export const DEFAULT_HOME_LAYOUT: HomeLayout = [
  { kind: "clock", x: 0, y: 0, w: 4, h: 3 },
  { kind: "weather", x: 0, y: 3, w: 4, h: 5 },
  { kind: "photos", x: 4, y: 0, w: 5, h: 5 },
  { kind: "news", x: 4, y: 5, w: 5, h: 3 },
  { kind: "now", x: 9, y: 0, w: 3, h: 8 },
];

/**
 * 家のある場所として選べる所（都道府県庁のある市）。`pref` は都道府県（「県」などを外した名前）で、地震の知らせを、
 * この都道府県の物だけに絞る時に使う（設定の `quakePlace`）。家の住所そのものは、どこにも送らない。
 * 前は、天気予報の場所でもあった（Open-Meteo に、この緯度・経度で尋ねていた）。いまの天気予報は、
 * Home Assistant の天気（`weather.*`）から取るので、ここは使わない（名前は、前のまま）。
 */
export const WEATHER_PLACES = [
  { id: "sapporo", name: "札幌", pref: "北海道", latitude: 43.06, longitude: 141.35 },
  { id: "aomori", name: "青森", pref: "青森", latitude: 40.82, longitude: 140.74 },
  { id: "morioka", name: "盛岡", pref: "岩手", latitude: 39.7, longitude: 141.15 },
  { id: "sendai", name: "仙台", pref: "宮城", latitude: 38.27, longitude: 140.87 },
  { id: "akita", name: "秋田", pref: "秋田", latitude: 39.72, longitude: 140.1 },
  { id: "yamagata", name: "山形", pref: "山形", latitude: 38.24, longitude: 140.36 },
  { id: "fukushima", name: "福島", pref: "福島", latitude: 37.75, longitude: 140.47 },
  { id: "mito", name: "水戸", pref: "茨城", latitude: 36.34, longitude: 140.45 },
  { id: "utsunomiya", name: "宇都宮", pref: "栃木", latitude: 36.57, longitude: 139.88 },
  { id: "maebashi", name: "前橋", pref: "群馬", latitude: 36.39, longitude: 139.06 },
  { id: "saitama", name: "さいたま", pref: "埼玉", latitude: 35.86, longitude: 139.65 },
  { id: "chiba", name: "千葉", pref: "千葉", latitude: 35.61, longitude: 140.12 },
  { id: "tokyo", name: "東京", pref: "東京", latitude: 35.69, longitude: 139.69 },
  { id: "yokohama", name: "横浜", pref: "神奈川", latitude: 35.45, longitude: 139.64 },
  { id: "niigata", name: "新潟", pref: "新潟", latitude: 37.9, longitude: 139.02 },
  { id: "toyama", name: "富山", pref: "富山", latitude: 36.7, longitude: 137.21 },
  { id: "kanazawa", name: "金沢", pref: "石川", latitude: 36.59, longitude: 136.63 },
  { id: "fukui", name: "福井", pref: "福井", latitude: 36.07, longitude: 136.22 },
  { id: "kofu", name: "甲府", pref: "山梨", latitude: 35.66, longitude: 138.57 },
  { id: "nagano", name: "長野", pref: "長野", latitude: 36.65, longitude: 138.18 },
  { id: "gifu", name: "岐阜", pref: "岐阜", latitude: 35.39, longitude: 136.72 },
  { id: "shizuoka", name: "静岡", pref: "静岡", latitude: 34.98, longitude: 138.38 },
  { id: "nagoya", name: "名古屋", pref: "愛知", latitude: 35.18, longitude: 136.91 },
  { id: "tsu", name: "津", pref: "三重", latitude: 34.73, longitude: 136.51 },
  { id: "otsu", name: "大津", pref: "滋賀", latitude: 35.0, longitude: 135.87 },
  { id: "kyoto", name: "京都", pref: "京都", latitude: 35.02, longitude: 135.76 },
  { id: "osaka", name: "大阪", pref: "大阪", latitude: 34.69, longitude: 135.52 },
  { id: "kobe", name: "神戸", pref: "兵庫", latitude: 34.69, longitude: 135.18 },
  { id: "nara", name: "奈良", pref: "奈良", latitude: 34.69, longitude: 135.83 },
  { id: "wakayama", name: "和歌山", pref: "和歌山", latitude: 34.23, longitude: 135.17 },
  { id: "tottori", name: "鳥取", pref: "鳥取", latitude: 35.5, longitude: 134.24 },
  { id: "matsue", name: "松江", pref: "島根", latitude: 35.47, longitude: 133.05 },
  { id: "okayama", name: "岡山", pref: "岡山", latitude: 34.66, longitude: 133.93 },
  { id: "hiroshima", name: "広島", pref: "広島", latitude: 34.4, longitude: 132.46 },
  { id: "yamaguchi", name: "山口", pref: "山口", latitude: 34.19, longitude: 131.47 },
  { id: "tokushima", name: "徳島", pref: "徳島", latitude: 34.07, longitude: 134.56 },
  { id: "takamatsu", name: "高松", pref: "香川", latitude: 34.34, longitude: 134.04 },
  { id: "matsuyama", name: "松山", pref: "愛媛", latitude: 33.84, longitude: 132.77 },
  { id: "kochi", name: "高知", pref: "高知", latitude: 33.56, longitude: 133.53 },
  { id: "fukuoka", name: "福岡", pref: "福岡", latitude: 33.61, longitude: 130.42 },
  { id: "saga", name: "佐賀", pref: "佐賀", latitude: 33.25, longitude: 130.3 },
  { id: "nagasaki", name: "長崎", pref: "長崎", latitude: 32.74, longitude: 129.87 },
  { id: "kumamoto", name: "熊本", pref: "熊本", latitude: 32.79, longitude: 130.74 },
  { id: "oita", name: "大分", pref: "大分", latitude: 33.24, longitude: 131.61 },
  { id: "miyazaki", name: "宮崎", pref: "宮崎", latitude: 31.91, longitude: 131.42 },
  { id: "kagoshima", name: "鹿児島", pref: "鹿児島", latitude: 31.56, longitude: 130.56 },
  { id: "naha", name: "那覇", pref: "沖縄", latitude: 26.21, longitude: 127.68 },
] as const;
export type WeatherPlaceId = (typeof WEATHER_PLACES)[number]["id"];
const weatherPlaceIds = WEATHER_PLACES.map((place) => place.id) as [
  WeatherPlaceId,
  ...WeatherPlaceId[],
];

/**
 * ニュースの出どころ。Home Assistant（HA）の feedreader の連携の、フィードごとの `event.*` のエンティティの id。
 * フィード（RSS・Atom の URL）は、HA の画面で足す。comu は、HA が届けた見出しを覚えて出す。
 */
export const newsSourceIdSchema = z
  .string()
  .max(255)
  .regex(/^event\.[a-z0-9_]+$/);

/** 選べるフィードの数の上限。 */
export const NEWS_SOURCES_MAX = 10;

/** ニュースの出どころの並び（選んだ物だけ。空は、出さない）。同じ物は、1 つまで。 */
export const newsSourcesSchema = z
  .array(newsSourceIdSchema)
  .max(NEWS_SOURCES_MAX)
  .refine((sources) => new Set(sources).size === sources.length, {
    message: "同じフィードが 2 つある",
  });

/**
 * 地震の知らせ（緊急地震速報・地震情報）を、どこの物まで受けるか。
 * - `off`: 受けない（家の外へ、つながない）
 * - `area`: 選んだ場所の都道府県の物だけ（場所を選んでいない間は、何も出ない）
 * - `all`: 全国の物
 */
export const QUAKE_SCOPES = ["off", "area", "all"] as const;
export const quakeScopeSchema = z.enum(QUAKE_SCOPES);
export type QuakeScope = z.infer<typeof quakeScopeSchema>;

/**
 * 震度の数（P2P地震情報と同じ）: 10＝震度 1、20＝2、30＝3、40＝4、45＝5 弱、50＝5 強、55＝6 弱、60＝6 強、70＝7。
 * 46 は「5 弱以上と推定」、99 は「〜程度以上」（緊急地震速報の上限）、-1 は「分からない」。
 */
export const QUAKE_SCALES = [10, 20, 30, 40, 45, 50, 55, 60, 70] as const;
const SCALE_WORDS: Record<number, string> = {
  10: "1",
  20: "2",
  30: "3",
  40: "4",
  45: "5 弱",
  46: "5 弱以上",
  50: "5 強",
  55: "6 弱",
  60: "6 強",
  70: "7",
};
/** 震度の数を、言葉（「5 弱」）にする。分からない数は null。 */
export function quakeScaleWord(scale: number): string | null {
  return SCALE_WORDS[scale] ?? null;
}

/**
 * 地震情報（起きた地震の、各地の震度）を知らせる、いちばん小さい震度。null は、知らせない。
 * 緊急地震速報は、この値に関わらず、受けていれば出る。
 */
export const quakeInfoMinScaleSchema = z
  .number()
  .int()
  .refine((scale) => (QUAKE_SCALES as readonly number[]).includes(scale))
  .nullable();

/**
 * 緊急地震速報の音（初めから入っている、comu の音。その場で作る）。管理者が、聞き比べて選ぶ。
 * 放送や携帯電話の、決まった報知音（NHK のチャイム音など）は、権利を持つ所の許しが要るので、入れていない・まねもしない。
 * 使ってよい音のファイルを持っている時は、家の音の `alarm`（`SOUND_SLOTS`）に入れて、「自分で入れた音」（`custom`）を選ぶ。
 */
export const QUAKE_ALARM_SOUNDS = [
  { id: "two-tone", name: "ピポッ（高い 2 つの音）" },
  { id: "hi-lo", name: "ピーポー（高い音・低い音）" },
  { id: "buzzer", name: "ブザー（強く短い音）" },
  { id: "bell", name: "鐘（速く打つ音）" },
] as const;
export type QuakeAlarmSound = (typeof QUAKE_ALARM_SOUNDS)[number]["id"];
const quakeAlarmSoundIds = QUAKE_ALARM_SOUNDS.map((sound) => sound.id) as [
  QuakeAlarmSound,
  ...QuakeAlarmSound[],
];
export const quakeAlarmSoundSchema = z.enum(quakeAlarmSoundIds);
export const DEFAULT_QUAKE_ALARM_SOUND: QuakeAlarmSound = "two-tone";
/**
 * 速報で鳴らす音の選び方: comu の音のどれか、または、自分で入れた音（`custom`。家の音の `alarm` に入れたファイル）。
 * `custom` を選んでいても、ファイルが無い・開けない画面では、初めの音で代える（音が鳴らないままにはしない）。
 */
export const quakeAlarmChoiceSchema = z.enum([...quakeAlarmSoundIds, "custom"]);
export type QuakeAlarmChoice = z.infer<typeof quakeAlarmChoiceSchema>;

/** 写真立ての、1 枚を出しておく秒数。 */
export const homePhotoSecondsSchema = z.number().int().min(5).max(3600);
export const DEFAULT_HOME_PHOTO_SECONDS = 20;

/** 写真立ての写真の形式と、大きさ・枚数の上限。画面は、送る前に縮める。 */
export const HOME_PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const HOME_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const HOME_PHOTO_MAX_COUNT = 30;

/**
 * 天気予報の出どころ（Home Assistant の `weather.*` のエンティティの id）。
 * HA のエンティティの id は、小文字・数字・下線だけ。
 */
export const weatherSourceIdSchema = z
  .string()
  .max(255)
  .regex(/^weather\.[a-z0-9_]+$/);

/**
 * `PATCH /api/home/settings` の本文。変えるものだけを入れる（どれか 1 つは要る）。
 * 天気予報の出どころは、null で「選ばない」（天気予報を出さない）。
 */
export const updateHomeSettingsRequestSchema = z
  .object({
    weatherSource: weatherSourceIdSchema.nullable().optional(),
    newsSources: newsSourcesSchema.optional(),
    photoSeconds: homePhotoSecondsSchema.optional(),
    quakeScope: quakeScopeSchema.optional(),
    /**
     * 地震の知らせを絞る都道府県（`WEATHER_PLACES` の id で言う。使うのは、その都道府県の名前だけ）。
     * null は、決めていない（「選んだ都道府県だけ」にしても、絞れないので、知らせない）。
     */
    quakePlace: z.enum(weatherPlaceIds).nullable().optional(),
    quakeInfoMinScale: quakeInfoMinScaleSchema.optional(),
    quakeAlarmSound: quakeAlarmChoiceSchema.optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    message: "変えるものが、どれか 1 つは要る",
  });

/** `PUT /api/home/layout` の本文。 */
export const saveHomeLayoutRequestSchema = z.object({ layout: homeLayoutSchema });

/**
 * ホームの画面の全部（配置・設定・写真の一覧）。`GET /api/home` と、変える操作の返事。
 * 画面が古くても読めるように、種類や id は、ここでは字のまま受ける（知らない物は、画面が出さない）。
 */
export const homeSchema = z.object({
  layout: z.array(
    z.object({
      kind: z.string(),
      x: z.number().int(),
      y: z.number().int(),
      w: z.number().int(),
      h: z.number().int(),
    }),
  ),
  settings: z.object({
    /** ニュースの出どころ（HA の feedreader の `event.*` のエンティティの id）。空は、選んでいない */
    newsSources: z.array(z.string()),
    photoSeconds: z.number().int(),
    quakeScope: z.string(),
    quakeInfoMinScale: z.number().int().nullable(),
    // 後から足した物（前の版の api の返事には、無い）
    quakePlace: z.string().nullable().optional(),
    quakeAlarmSound: z.string().optional(),
    /** 天気予報の出どころ（HA の `weather.*` のエンティティの id）。null は、選んでいない */
    weatherSource: z.string().nullable().optional(),
  }),
  /** 写真立ての写真（入れた順）。中身は `GET /api/home/photos/:id`。 */
  photos: z.array(z.object({ id: z.uuid() })),
});
export const homeResponseSchema = z.object({ home: homeSchema });

/** 配置のうち、この画面が知っている物だけを返す（新しい api が、知らない物を足していても、壊れない）。 */
export function knownHomeWidgets(layout: z.infer<typeof homeSchema>["layout"]): HomeWidget[] {
  return layout.filter((widget): widget is HomeWidget =>
    (HOME_WIDGET_KINDS as readonly string[]).includes(widget.kind),
  );
}

/**
 * `GET /api/home/weather/sources` の返事（管理者だけ）。Home Assistant（HA）にある天気（`weather.*`）の一覧。
 * 管理の「天気・ニュース」で、出どころを選ぶのに使う。`homeAssistant` は、api と HA のつながり
 * （つながっていない間の一覧は、最後に知っていた物。初めは空）。
 */
export const weatherSourcesResponseSchema = z.object({
  homeAssistant: homeAssistantStatusSchema,
  sources: z.array(
    z.object({
      /** HA のエンティティの id（`weather.home` など）。設定の `weatherSource` に入れる */
      id: z.string(),
      /** HA での名前 */
      name: z.string(),
      /** HA で、いま使えるか */
      available: z.boolean(),
    }),
  ),
});

/**
 * `GET /api/home/news/sources` の返事（管理者だけ）。Home Assistant（HA）にあるニュースのフィード
 * （feedreader の連携の `event.*`）の一覧。形は、天気の一覧と同じ。
 */
export const newsSourcesResponseSchema = weatherSourcesResponseSchema;

/**
 * `GET /api/home/weather` の返事。天気の種類は、WMO の番号（`code`）で渡す（言葉と絵は、画面が決める。
 * api が、HA の天気の言葉を、この番号に直す）。`placeName` は、HA での、その天気の名前。
 * 出どころを選んでいなければ 404 `weather_not_set`、取れなければ 502 `weather_unavailable`。
 */
export const weatherResponseSchema = z.object({
  weather: z.object({
    placeName: z.string(),
    current: z.object({
      /** 気温（℃）。 */
      temperature: z.number(),
      code: z.number().int(),
      isDay: z.boolean(),
    }),
    /** きょうから、数日分。 */
    days: z.array(
      z.object({
        /** 日付（YYYY-MM-DD。その場所の暦）。 */
        date: z.string(),
        code: z.number().int(),
        max: z.number(),
        min: z.number(),
        /** 降水確率（%）。分からなければ null。 */
        rainChance: z.number().nullable(),
        /** 日の出・日の入りの時刻（その場所の時計の「06:30」）。分からなければ null。 */
        sunrise: z.string().nullable().optional(),
        sunset: z.string().nullable().optional(),
      }),
    ),
    /** 時間ごとの予報（`days` と同じ日数分）。広げた天気予報で出す。 */
    hours: z
      .array(
        z.object({
          /** その場所の時計の「2026-11-29T06:00」（時差は付けない）。 */
          time: z.string(),
          temperature: z.number(),
          code: z.number().int(),
          isDay: z.boolean(),
          /** 降水確率（%）・雨の量（mm）・風の速さ（m/秒）。分からなければ null。 */
          rainChance: z.number().nullable(),
          rain: z.number().nullable(),
          wind: z.number().nullable(),
        }),
      )
      .optional(),
    fetchedAt: z.iso.datetime(),
  }),
});

/**
 * `GET /api/home/news` の返事。Home Assistant の feedreader が届けた見出しを、api が覚えておいた物（選んだフィードを、
 * 順に混ぜて、新しい物から並べる）。まだ 1 つも届いていなければ、`items` は空。
 * フィードを 1 つも選んでいなければ 404 `news_not_set`。
 */
export const newsResponseSchema = z.object({
  news: z.object({
    /** どこから来たか（いまは、いつも「Home Assistant」） */
    sourceName: z.string(),
    items: z.array(
      z.object({
        title: z.string(),
        /** フィードの名前（HA での名前。「主なニュース」など）。 */
        topic: z.string(),
        /** その記事を書いた所（新聞・放送局の名前）。分からなければ null。 */
        source: z.string().nullable(),
        publishedAt: z.iso.datetime().nullable(),
        /**
         * 同じ出来事を、ほかの所が伝えた見出し（見出しを押した時に出す）。Google ニュースのフィードは、記事の説明に、
         * これを並べている（説明の文も画像も無い）。ほかのフィードでは、無い。
         */
        related: z.array(z.object({ title: z.string(), source: z.string().nullable() })).optional(),
      }),
    ),
    /** いちばん新しい見出しを覚えた時（無ければ、答えた時） */
    fetchedAt: z.iso.datetime(),
  }),
});

/**
 * 地震の知らせ。api が、P2P地震情報から受けた物を、家に関わる分だけ、タブレットへ合図（`alert`）で送る（スマホやパソコンの画面には、送らない）。
 * - `eew`: 緊急地震速報（警報）。画面いっぱいに出して、音で知らせる。同じ地震の続報は、`eventId` が同じ
 * - `quake`: 地震情報（起きた地震の震度）。上に、しばらく出す
 * 時刻は、どれも ISO 8601。震度の数は `QUAKE_SCALES` を参照。
 */
export const homeAlertSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("eew"),
    /** この知らせの id（同じ物が 2 度届いた時に、見分ける）。 */
    id: z.string(),
    /** 地震ごとの id。続報・取り消しは、同じ id で届く。 */
    eventId: z.string(),
    /** 取り消し（さきほどの速報は、間違いだった）。 */
    cancelled: z.boolean(),
    issuedAt: z.iso.datetime(),
    /** 震源の地名。分からなければ null。 */
    hypocenter: z.string().nullable(),
    /** 強い揺れが予想される地域。`mine` は、選んだ場所の都道府県か。 */
    areas: z.array(
      z.object({
        name: z.string(),
        /** 予想される震度の下限と上限（99 は「〜以上」、-1 は「分からない」）。 */
        scaleFrom: z.number(),
        scaleTo: z.number(),
        mine: z.boolean(),
      }),
    ),
  }),
  z.object({
    kind: z.literal("quake"),
    id: z.string(),
    /** 地震が起きた時。 */
    occurredAt: z.iso.datetime(),
    hypocenter: z.string().nullable(),
    magnitude: z.number().nullable(),
    /** 全国での、いちばん大きい震度。 */
    maxScale: z.number(),
    /** 選んだ場所の都道府県での、いちばん大きい震度。揺れていない・場所を選んでいない時は null。 */
    localScale: z.number().nullable(),
    /** 選んだ場所の都道府県の名前（`localScale` がある時）。 */
    localName: z.string().nullable(),
    /** 津波の心配。 */
    tsunami: z.enum(["none", "unknown", "checking", "slight", "watch", "warning"]),
  }),
]);
export type HomeAlert = z.infer<typeof homeAlertSchema>;

export type UpdateHomeSettingsRequest = z.infer<typeof updateHomeSettingsRequestSchema>;
export type SaveHomeLayoutRequest = z.infer<typeof saveHomeLayoutRequestSchema>;
export type Home = z.infer<typeof homeSchema>;
export type HomeResponse = z.infer<typeof homeResponseSchema>;
export type WeatherSourcesResponse = z.infer<typeof weatherSourcesResponseSchema>;
export type Weather = z.infer<typeof weatherResponseSchema>["weather"];
export type WeatherResponse = z.infer<typeof weatherResponseSchema>;
export type NewsSourcesResponse = z.infer<typeof newsSourcesResponseSchema>;
export type News = z.infer<typeof newsResponseSchema>["news"];
export type NewsResponse = z.infer<typeof newsResponseSchema>;
