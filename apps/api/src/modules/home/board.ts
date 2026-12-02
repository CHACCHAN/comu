// ホームの配置と設定（home_board の、ただ 1 つの行）と、写真の一覧（home_photos）を読む所。
import type { Home, QuakeAlarmChoice, WeatherPlaceId } from "@comu/shared";
import {
  DEFAULT_HOME_LAYOUT,
  DEFAULT_HOME_PHOTO_SECONDS,
  DEFAULT_QUAKE_ALARM_SOUND,
  homeLayoutSchema,
  NEWS_SOURCES_MAX,
  newsSourceIdSchema,
  QUAKE_SCALES,
  quakeAlarmChoiceSchema,
  WEATHER_PLACES,
  weatherSourceIdSchema,
} from "@comu/shared";
import { db } from "../../platform/db";
import { type QuakeSettings, quakeScopeOf } from "./quake";

/** 配置と設定の、ただ 1 つの行の id。 */
export const BOARD_ID = 1;

// DB には、字のまま置いてある。いまの版が知らない値（前の版の物）は、選んでいない扱いにする
const placeOf = (id: string | null | undefined): WeatherPlaceId | null =>
  WEATHER_PLACES.find((place) => place.id === id)?.id ?? null;
const newsSourcesOf = (ids: string[] | undefined): string[] =>
  [...new Set(ids ?? [])]
    .filter((id) => newsSourceIdSchema.safeParse(id).success)
    .slice(0, NEWS_SOURCES_MAX);
const minScaleOf = (scale: number | null | undefined): number | null =>
  (QUAKE_SCALES as readonly number[]).includes(scale ?? -1) ? (scale ?? null) : null;

export function readBoard() {
  return db.homeBoard.findUnique({ where: { id: BOARD_ID } });
}

type Board = Awaited<ReturnType<typeof readBoard>>;

function settingsOf(board: Board): Home["settings"] & {
  weatherSource: string | null;
  quakePlace: WeatherPlaceId | null;
  quakeAlarmSound: QuakeAlarmChoice;
} {
  return {
    weatherSource: weatherSourceIdSchema.safeParse(board?.weatherSource).data ?? null,
    newsSources: newsSourcesOf(board?.newsSources),
    photoSeconds: board?.photoSeconds ?? DEFAULT_HOME_PHOTO_SECONDS,
    quakeScope: quakeScopeOf(board?.quakeScope),
    quakeInfoMinScale: minScaleOf(board?.quakeInfoMinScale),
    quakePlace: placeOf(board?.quakePlace),
    quakeAlarmSound:
      quakeAlarmChoiceSchema.safeParse(board?.quakeAlarmSound).data ?? DEFAULT_QUAKE_ALARM_SOUND,
  };
}

/** いまの設定（行が無い間は、初めの値）。 */
export async function readSettings() {
  return settingsOf(await readBoard());
}

/** 地震の知らせの絞り込みに使う設定。 */
export async function readQuakeSettings(): Promise<QuakeSettings> {
  const settings = await readSettings();
  return {
    scope: quakeScopeOf(settings.quakeScope),
    place: settings.quakePlace,
    infoMinScale: settings.quakeInfoMinScale,
  };
}

/** いまのホームの全部。行が無い・読めない配置（前の版の形）の時は、初めの配置。 */
export async function readHome(): Promise<Home> {
  const [board, photos] = await Promise.all([
    readBoard(),
    // id は、作った順に並ぶ（UUID v7）
    db.homePhoto.findMany({ select: { id: true }, orderBy: { id: "asc" } }),
  ]);
  const layout = homeLayoutSchema.safeParse(board?.layout);
  return {
    layout: layout.success ? layout.data : DEFAULT_HOME_LAYOUT,
    settings: settingsOf(board),
    photos,
  };
}
