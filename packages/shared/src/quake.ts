// 地震の知らせ（緊急地震速報・地震情報）の読み方。P2P地震情報（https://www.p2pquake.net/）の WebSocket から届いた物を、
// 家に関わる分だけ、画面に出す形（`HomeAlert`）に直す。
// - P2P地震情報につなぐのは、タブレット（端末トークンの画面）。受けた物を自分の画面に出し、api にも渡す。
//   api は、同じ物を 1 度だけにして、ほかのタブレット（つなげなかった物）へ配る。どちらも、この読み方で絞る
// - P2P地震情報の緊急地震速報は、無保証（遅れる・届かないことがある）。スマホやテレビの速報の代わりにはしない
import { z } from "zod";
import {
  type HomeAlert,
  type QuakeScope,
  quakeScopeSchema,
  WEATHER_PLACES,
  type WeatherPlaceId,
} from "./home";

/** P2P地震情報の情報コード。 */
const EEW = 556;
const QUAKE = 551;

/** 絞り込みに使う設定。 */
export type QuakeSettings = {
  scope: QuakeScope;
  place: WeatherPlaceId | null;
  /** 地震情報を知らせる、いちばん小さい震度。null は、知らせない。 */
  infoMinScale: number | null;
};

export function quakeScopeOf(value: string | null | undefined): QuakeScope {
  const parsed = quakeScopeSchema.safeParse(value);
  return parsed.success ? parsed.data : "off";
}

const eewSchema = z.object({
  code: z.literal(EEW),
  test: z.boolean().optional(),
  cancelled: z.boolean(),
  issue: z.object({ time: z.string(), eventId: z.string() }),
  earthquake: z
    .object({ hypocenter: z.object({ name: z.string().optional() }).optional() })
    .optional(),
  areas: z
    .array(
      z.object({
        pref: z.string(),
        name: z.string(),
        scaleFrom: z.number(),
        scaleTo: z.number(),
      }),
    )
    .optional(),
});

const quakeSchema = z.object({
  code: z.literal(QUAKE),
  issue: z.object({ type: z.string() }),
  earthquake: z.object({
    time: z.string(),
    hypocenter: z
      .object({ name: z.string().optional(), magnitude: z.number().optional() })
      .optional(),
    maxScale: z.number().optional(),
    domesticTsunami: z.string().optional(),
  }),
  points: z.array(z.object({ pref: z.string(), scale: z.number() })).optional(),
});

/** 震度の載っている地震情報（震度速報・震度と震源・各地の震度）。震源だけ・遠地の地震は、知らせない。 */
const WITH_SCALE = new Set(["ScalePrompt", "ScaleAndDestination", "DetailScale"]);

const TSUNAMI: Record<string, Extract<HomeAlert, { kind: "quake" }>["tsunami"]> = {
  None: "none",
  Unknown: "unknown",
  Checking: "checking",
  NonEffective: "slight",
  Watch: "watch",
  Warning: "warning",
};

/** P2P地震情報の時刻（日本の時刻の「2026/11/19 02:22:30」。秒の下が付くこともある）を、ISO 8601 にする。 */
export function parseJst(text: string): string | null {
  const found = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(text);
  if (found === null) return null;
  const [, year, month, day, hour, minute, second] = found;
  const time = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+09:00`);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/**
 * P2P地震情報から受けた 1 つを、画面に渡す知らせにする。家に関わらない物・知らない物・訓練は null。
 * 「選んだ場所の都道府県か」は、地域の名前の頭で見分ける（緊急地震速報は「熊本」、地震情報は「熊本県」と書いてある）。
 */
export function toAlert(
  raw: unknown,
  settings: QuakeSettings,
  now: () => number = Date.now,
): HomeAlert | null {
  const id = quakeIdOf(raw);
  if (id === null || settings.scope === "off") return null;
  const place = WEATHER_PLACES.find((candidate) => candidate.id === settings.place) ?? null;
  const isMine = (...names: string[]) =>
    place !== null && names.some((name) => name.startsWith(place.pref));

  const eew = eewSchema.safeParse(raw);
  if (eew.success) {
    const { data } = eew;
    if (data.test === true) return null;
    const areas = (data.areas ?? []).map((area) => ({
      name: area.name,
      scaleFrom: area.scaleFrom,
      scaleTo: area.scaleTo,
      mine: isMine(area.pref, area.name),
    }));
    // 取り消しには、地域が付かない。出していた速報を消せるように、いつも通す（出していなければ、画面が捨てる）
    if (!data.cancelled && settings.scope === "area" && !areas.some((area) => area.mine)) {
      return null;
    }
    return {
      kind: "eew",
      id,
      eventId: data.issue.eventId,
      cancelled: data.cancelled,
      issuedAt: parseJst(data.issue.time) ?? new Date(now()).toISOString(),
      hypocenter: data.earthquake?.hypocenter?.name || null,
      // 選んだ場所の地域を、先に並べる
      areas: [...areas.filter((area) => area.mine), ...areas.filter((area) => !area.mine)],
    };
  }

  const quake = quakeSchema.safeParse(raw);
  if (quake.success) {
    const { data } = quake;
    if (settings.infoMinScale === null || !WITH_SCALE.has(data.issue.type)) return null;
    const maxScale = data.earthquake.maxScale ?? -1;
    const local = (data.points ?? [])
      .filter((point) => isMine(point.pref))
      .reduce<number | null>((max, point) => Math.max(max ?? -1, point.scale), null);
    const measured = settings.scope === "area" ? (local ?? -1) : maxScale;
    if (measured < settings.infoMinScale) return null;
    const magnitude = data.earthquake.hypocenter?.magnitude ?? -1;
    return {
      kind: "quake",
      // 同じ地震の続きの情報（震度速報 → 各地の震度）は、同じ id にする（画面が、前の物と入れ替える）
      id: `quake:${data.earthquake.time}`,
      occurredAt: parseJst(data.earthquake.time) ?? new Date(now()).toISOString(),
      hypocenter: data.earthquake.hypocenter?.name || null,
      magnitude: magnitude < 0 ? null : magnitude,
      maxScale,
      localScale: local,
      localName: local === null || place === null ? null : place.pref,
      tsunami: TSUNAMI[data.earthquake.domesticTsunami ?? "Unknown"] ?? "unknown",
    };
  }
  return null;
}

/**
 * 受けた物が、知らせになりうる種類（緊急地震速報・地震情報）なら、その id。ほかは null。
 * 多くは、関わりのない「各地域のピア数」など（DB を見る前に捨てる）。
 * id は、WebSocket では `_id`、過去の情報を取る api では `id` に入っている。
 */
export function quakeIdOf(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { code, id, _id } = raw as { code?: unknown; id?: unknown; _id?: unknown };
  if (code !== EEW && code !== QUAKE) return null;
  return typeof _id === "string" ? _id : typeof id === "string" ? id : null;
}

/** ホームの設定（`GET /api/home` の `settings`）から、絞り込みに使う設定を作る。知らない値は、知らせない側に倒す。 */
export function quakeSettingsOf(settings: {
  quakeScope: string;
  quakePlace?: string | null;
  quakeInfoMinScale: number | null;
}): QuakeSettings {
  return {
    scope: quakeScopeOf(settings.quakeScope),
    place: WEATHER_PLACES.find((place) => place.id === settings.quakePlace)?.id ?? null,
    infoMinScale: settings.quakeInfoMinScale,
  };
}

/** 1 つの知らせ（P2P地震情報の JSON）の大きさの上限（バイト）。タブレットが api に渡す時に使う。 */
export const QUAKE_MESSAGE_MAX_BYTES = 64 * 1024;

/**
 * `POST /api/home/quake` の本文（端末だけ）。タブレットが P2P地震情報から受けた物を、そのまま渡す。
 * 中身は信じない: api が、知らせになる種類か・家に関わるかを、自分の設定で決め直す。
 */
export const quakeRelayRequestSchema = z.object({ message: z.unknown() });
export type QuakeRelayRequest = z.infer<typeof quakeRelayRequestSchema>;

/**
 * `GET /api/home/quake` の返事（端末だけ）。タブレットがつなぐ P2P地震情報の口。
 * 管理者が地震の知らせを「受けない」にしている間は null（家の外へ、つながない）。
 */
export const quakeSourceResponseSchema = z.object({
  quake: z.object({ url: z.string().nullable() }),
});
export type QuakeSourceResponse = z.infer<typeof quakeSourceResponseSchema>;
