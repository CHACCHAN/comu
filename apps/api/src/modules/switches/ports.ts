// switches が、ほかのモジュールに頼むこと。switches はほかのモジュールを import しないので、
// 中身は app.ts が渡す（Home Assistant とのつながりは homeassistant）。
import type { HomeAssistantStatus } from "@comu/shared";

/** Home Assistant（HA）にある照明かスイッチ（`light.*`・`switch.*`）。 */
export type SourceSwitch = {
  entityId: string;
  name: string;
  /** HA が「使える」と言っているか（電源が切れている・届かない物は false） */
  available: boolean;
  /** 点いているか */
  on: boolean;
};

/**
 * `turn` が断る時の訳（`code` を持つ Error で断る）。
 * home_assistant_unavailable＝HA につながっていない、switch_not_in_home_assistant＝HA にその物が無い、
 * switch_failed＝HA が、点ける・消すをしくじった。
 */
export const SOURCE_ERROR_CODES = [
  "home_assistant_unavailable",
  "switch_not_in_home_assistant",
  "switch_failed",
] as const;
export type SourceErrorCode = (typeof SOURCE_ERROR_CODES)[number];

export type SwitchPorts = {
  homeAssistant: {
    /** api と HA のつながり */
    readonly status: HomeAssistantStatus;
    /** HA にある照明とスイッチ */
    switches(): SourceSwitch[];
    /** つながりか、照明とスイッチ（一覧・点いているか）が変わった時に呼ぶ。返る関数で、やめる */
    onChange(listener: () => void): () => void;
    /** 点ける（true）・消す（false）。HA が受け取るのを待つ。断る時は `code` を持つ Error */
    turn(entityId: string, on: boolean): Promise<void>;
  };
};
