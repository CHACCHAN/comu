// homeassistant: api と Home Assistant（HA）のつながり。持つテーブルは無い。
// HA に触るのは、このモジュールだけ。ほかのモジュールは、ここの型で、ports から使う（中身は app.ts が渡す）。
export {
  createHomeAssistant,
  HomeAssistantError,
  type HomeAssistantOptions,
} from "./home-assistant";
export type {
  HomeAssistant,
  HomeAssistantCamera,
  HomeAssistantDevice,
  HomeAssistantErrorCode,
  HomeAssistantFeed,
  HomeAssistantForecast,
  HomeAssistantForecastEntry,
  HomeAssistantHeadline,
  HomeAssistantSwitch,
  HomeAssistantWeatherSource,
  WebRtcEvent,
  WebRtcSession,
} from "./types";
