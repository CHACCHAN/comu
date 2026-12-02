import { expect, test } from "bun:test";
import type { HassEntityStates } from "home-assistant-js-websocket";
import {
  currentOf,
  forecastEntriesOf,
  forecastKindsOf,
  nameOf,
  sunOf,
  unitsOf,
  weatherSourcesOf,
} from "./weather";

type Entity = HassEntityStates[string];

function entity(entityId: string, state: string, attributes: Record<string, unknown> = {}): Entity {
  return {
    entity_id: entityId,
    state,
    attributes,
    last_changed: "2026-12-02T00:00:00+00:00",
    last_updated: "2026-12-02T00:00:00+00:00",
    context: { id: "c", parent_id: null, user_id: null },
  };
}

const states = (...entities: Entity[]): HassEntityStates =>
  Object.fromEntries(entities.map((each) => [each.entity_id, each]));

const METRIC = { temperature: "°C", windSpeed: "km/h", precipitation: "mm" };

test("天気の一覧: weather.* だけを、名前の順に。名前が無ければ、エンティティの id", () => {
  expect(
    weatherSourcesOf(
      states(
        entity("weather.home", "sunny", { friendly_name: "家", access_token: "secret" }),
        entity("weather.away", "unavailable", { friendly_name: "いなか" }),
        entity("weather.no_name", "unknown", { friendly_name: " " }),
        entity("sensor.weather_station", "20", { friendly_name: "あ" }),
        entity("sun.sun", "above_horizon"),
      ),
    ),
  ).toEqual([
    { entityId: "weather.no_name", name: "weather.no_name", available: false },
    { entityId: "weather.away", name: "いなか", available: false },
    { entityId: "weather.home", name: "家", available: true },
  ]);
  expect(nameOf(entity("weather.x", "sunny", { friendly_name: 3 }))).toBe("weather.x");
});

test("頼める予報: supported_features のビットから。日ごとが無く、昼と夜があれば、それで代える", () => {
  const kinds = (features: unknown) =>
    forecastKindsOf(entity("weather.x", "sunny", { supported_features: features }));
  expect(kinds(3)).toEqual({ daily: "daily", hourly: true });
  expect(kinds(1)).toEqual({ daily: "daily", hourly: false });
  expect(kinds(6)).toEqual({ daily: "twice_daily", hourly: true });
  expect(kinds(7)).toEqual({ daily: "daily", hourly: true });
  expect(kinds(0)).toEqual({ daily: null, hourly: false });
  expect(kinds(undefined)).toEqual({ daily: null, hourly: false });
});

test("いまの様子: 気温を ℃ にする。読めない気温は null", () => {
  const fahrenheit = entity("weather.x", "rainy", { temperature: 50, temperature_unit: "°F" });
  expect(unitsOf(fahrenheit)).toEqual({
    temperature: "°F",
    windSpeed: "km/h",
    precipitation: "mm",
  });
  expect(currentOf(fahrenheit, unitsOf(fahrenheit))).toEqual({
    condition: "rainy",
    temperature: 10,
  });
  expect(currentOf(entity("weather.x", "sunny", { temperature: "15" }), METRIC)).toEqual({
    condition: "sunny",
    temperature: null,
  });
});

test("日の出・日の入り: sun.sun から。無い・使えない時は null", () => {
  expect(sunOf(states(entity("weather.x", "sunny")))).toBeNull();
  expect(sunOf(states(entity("sun.sun", "unavailable")))).toBeNull();
  expect(
    sunOf(
      states(
        entity("sun.sun", "below_horizon", {
          next_rising: "2026-12-02T21:33:00+00:00",
          next_setting: "壊れた時",
        }),
      ),
    ),
  ).toEqual({ aboveHorizon: false, nextRising: "2026-12-02T21:33:00+00:00", nextSetting: null });
});

test("予報: `response.<エンティティ>.forecast` から読む。HA が出さない物は null、時の読めない物は捨てる", () => {
  const result = {
    context: { id: "x" },
    response: {
      "weather.home": {
        forecast: [
          {
            datetime: "2026-12-02T03:00:00+00:00",
            condition: "rainy",
            temperature: 14.5,
            templow: 6,
            precipitation: 3.2,
            precipitation_probability: 80,
            wind_speed: 18,
            humidity: 70,
          },
          { datetime: "2026-12-03T03:00:00+00:00", condition: "", temperature: "寒い" },
          { datetime: "あした", condition: "sunny", temperature: 10 },
          "壊れた予報",
        ],
      },
      "weather.other": { forecast: [{ datetime: "2026-12-02T03:00:00+00:00" }] },
    },
  };
  expect(forecastEntriesOf(result, "weather.home", "daily", METRIC)).toEqual([
    {
      datetime: "2026-12-02T03:00:00+00:00",
      condition: "rainy",
      temperature: 14.5,
      templow: 6,
      precipitationProbability: 80,
      precipitation: 3.2,
      // 18 km/h = 5 m/秒
      windSpeed: 5,
    },
    {
      datetime: "2026-12-03T03:00:00+00:00",
      condition: null,
      temperature: null,
      templow: null,
      precipitationProbability: null,
      precipitation: null,
      windSpeed: null,
    },
  ]);
  for (const broken of [null, "x", {}, { response: [] }, { response: { "weather.home": {} } }]) {
    expect(forecastEntriesOf(broken, "weather.home", "daily", METRIC)).toEqual([]);
  }
});

test("予報: 単位を ℃・mm・m/秒 にそろえる。直せない単位は null", () => {
  const result = {
    response: {
      "weather.us": {
        forecast: [
          {
            datetime: "2026-12-02T12:00:00-05:00",
            temperature: 68,
            templow: 32,
            precipitation: 0.5,
            wind_speed: 10,
          },
        ],
      },
    },
  };
  const [imperial] = forecastEntriesOf(result, "weather.us", "daily", {
    temperature: "°F",
    windSpeed: "mph",
    precipitation: "in",
  });
  expect(imperial).toMatchObject({
    temperature: 20,
    templow: 0,
    precipitation: 12.7,
    windSpeed: 4.5,
  });
  const [odd] = forecastEntriesOf(result, "weather.us", "daily", {
    temperature: "K",
    windSpeed: "Beaufort",
    precipitation: "furlong",
  });
  expect(odd).toMatchObject({ temperature: -205.1, precipitation: null, windSpeed: null });
});

test("予報: 昼と夜（twice_daily）は、昼を 1 日にし、続く夜の気温を、いちばん低い気温にする", () => {
  const result = {
    response: {
      "weather.nws": {
        forecast: [
          { datetime: "2026-12-02T06:00:00+00:00", temperature: 3, is_daytime: false },
          { datetime: "2026-12-02T18:00:00+00:00", temperature: 12, is_daytime: true },
          { datetime: "2026-12-03T06:00:00+00:00", temperature: 4, is_daytime: false },
          { datetime: "2026-12-03T18:00:00+00:00", temperature: 11, is_daytime: true },
        ],
      },
    },
  };
  expect(
    forecastEntriesOf(result, "weather.nws", "twice_daily", METRIC).map(
      ({ datetime, temperature, templow }) => ({ datetime, temperature, templow }),
    ),
  ).toEqual([
    { datetime: "2026-12-02T18:00:00+00:00", temperature: 12, templow: 4 },
    { datetime: "2026-12-03T18:00:00+00:00", temperature: 11, templow: null },
  ]);
});
