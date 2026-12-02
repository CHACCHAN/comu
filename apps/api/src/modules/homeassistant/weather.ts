// HA の天気（weather.* のエンティティと、`weather.get_forecasts` の答え）を、外へ渡す形に直す所。
// - 単位は、HA の設定（メートル法・ヤード法）に関わらず、℃・mm・m/秒にそろえる
// - 使うのは、決めた所（名前・天気の言葉・気温・降水・風）だけ。ほかの属性は、外へ出さない
// - HA の答えの形が違っても、落ちない（読めない所は null・読めない予報は捨てる）
import type { HassEntityStates } from "home-assistant-js-websocket";
import type {
  HomeAssistantForecast,
  HomeAssistantForecastEntry,
  HomeAssistantWeatherSource,
} from "./types";

type Entity = HassEntityStates[string];

/** HA の天気が出せる予報（`supported_features` のビット）。 */
const FEATURE = { daily: 1, hourly: 2, twiceDaily: 4 } as const;

const UNAVAILABLE_STATES = new Set(["unavailable", "unknown"]);

/** その天気が出せる予報の種類（`weather.get_forecasts` の `type`）。 */
export type ForecastKind = "daily" | "hourly" | "twice_daily";

/** その天気の単位（エンティティの属性から）。 */
export type WeatherUnits = { temperature: string; windSpeed: string; precipitation: string };

/** HA のエンティティから、天気の一覧を作る（名前の順）。 */
export function weatherSourcesOf(entities: HassEntityStates): HomeAssistantWeatherSource[] {
  return Object.values(entities)
    .filter((entity) => entity.entity_id.startsWith("weather."))
    .map((entity) => ({
      entityId: entity.entity_id,
      name: nameOf(entity),
      available: !UNAVAILABLE_STATES.has(entity.state),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja") || a.entityId.localeCompare(b.entityId));
}

/** friendly_name（無ければ、エンティティ）。 */
export function nameOf(entity: Entity): string {
  const friendlyName: unknown = entity.attributes.friendly_name;
  return typeof friendlyName === "string" && friendlyName.trim() !== ""
    ? friendlyName
    : entity.entity_id;
}

/** その天気に頼める予報。日ごとが無く、昼と夜（twice_daily）がある時は、それを日ごとの代わりにする。 */
export function forecastKindsOf(entity: Entity): {
  daily: "daily" | "twice_daily" | null;
  hourly: boolean;
} {
  const features: unknown = entity.attributes.supported_features;
  const bits = typeof features === "number" ? features : 0;
  return {
    daily:
      (bits & FEATURE.daily) !== 0
        ? "daily"
        : (bits & FEATURE.twiceDaily) !== 0
          ? "twice_daily"
          : null,
    hourly: (bits & FEATURE.hourly) !== 0,
  };
}

export function unitsOf(entity: Entity): WeatherUnits {
  const text = (value: unknown, fallback: string) =>
    typeof value === "string" && value !== "" ? value : fallback;
  return {
    temperature: text(entity.attributes.temperature_unit, "°C"),
    windSpeed: text(entity.attributes.wind_speed_unit, "km/h"),
    precipitation: text(entity.attributes.precipitation_unit, "mm"),
  };
}

/** いまの様子（天気の言葉と気温）。 */
export function currentOf(entity: Entity, units: WeatherUnits): HomeAssistantForecast["current"] {
  return {
    condition: entity.state,
    temperature: celsius(numberOf(entity.attributes.temperature), units.temperature),
  };
}

/** 日の出・日の入り（sun.sun）。無ければ null。 */
export function sunOf(entities: HassEntityStates): HomeAssistantForecast["sun"] {
  const sun = entities["sun.sun"];
  if (sun === undefined || UNAVAILABLE_STATES.has(sun.state)) return null;
  return {
    aboveHorizon: sun.state === "above_horizon",
    nextRising: instantOf(sun.attributes.next_rising),
    nextSetting: instantOf(sun.attributes.next_setting),
  };
}

/**
 * `weather.get_forecasts` の答え（`{ response: { <entity_id>: { forecast: [...] } } }`）から、予報の並びを取り出す。
 * 時の読めない予報は、捨てる。`twice_daily`（昼と夜）は、昼を 1 日にし、続く夜の気温を、いちばん低い気温にする。
 */
export function forecastEntriesOf(
  result: unknown,
  entityId: string,
  kind: ForecastKind,
  units: WeatherUnits,
): HomeAssistantForecastEntry[] {
  const response = recordOf(recordOf(result)?.response);
  const forecast = recordOf(response?.[entityId])?.forecast;
  if (!Array.isArray(forecast)) return [];
  const entries: HomeAssistantForecastEntry[] = [];
  let lastDay: HomeAssistantForecastEntry | null = null;
  for (const item of forecast) {
    const raw = recordOf(item);
    const datetime = instantOf(raw?.datetime);
    if (raw === null || datetime === null) continue;
    const entry: HomeAssistantForecastEntry = {
      datetime,
      condition: typeof raw.condition === "string" && raw.condition !== "" ? raw.condition : null,
      temperature: celsius(numberOf(raw.temperature), units.temperature),
      templow: celsius(numberOf(raw.templow), units.temperature),
      precipitationProbability: numberOf(raw.precipitation_probability),
      precipitation: millimeters(numberOf(raw.precipitation), units.precipitation),
      windSpeed: metersPerSecond(numberOf(raw.wind_speed), units.windSpeed),
    };
    if (kind === "twice_daily" && raw.is_daytime === false) {
      // 夜: その前の昼の、いちばん低い気温にする
      if (lastDay !== null && lastDay.templow === null) lastDay.templow = entry.temperature;
      lastDay = null;
      continue;
    }
    entries.push(entry);
    lastDay = entry;
  }
  return entries;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 時（ISO の文字）として読める物だけ。 */
function instantOf(value: unknown): string | null {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

function celsius(value: number | null, unit: string): number | null {
  if (value === null) return null;
  if (unit === "°F") return round1(((value - 32) * 5) / 9);
  if (unit === "K") return round1(value - 273.15);
  return value;
}

function millimeters(value: number | null, unit: string): number | null {
  if (value === null) return null;
  if (unit === "in") return round1(value * 25.4);
  if (unit === "cm") return round1(value * 10);
  return unit === "mm" ? value : null;
}

/** m/秒に直す。直せない単位（Beaufort など）は null。 */
function metersPerSecond(value: number | null, unit: string): number | null {
  if (value === null) return null;
  const factor: Record<string, number> = {
    "m/s": 1,
    "km/h": 1 / 3.6,
    mph: 0.44704,
    kn: 0.514444,
    "ft/s": 0.3048,
  };
  const by = factor[unit];
  return by === undefined ? null : round1(value * by);
}
