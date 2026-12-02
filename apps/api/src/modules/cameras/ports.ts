// cameras が、ほかのモジュールに頼むこと。cameras はほかのモジュールを import しないので、
// 中身は app.ts が渡す（Home Assistant とのつながりは homeassistant）。
import type { CameraPanTiltMove, HomeAssistantStatus, IceCandidate } from "@comu/shared";

/** Home Assistant（HA）にあるカメラ。 */
export type SourceCamera = {
  entityId: string;
  name: string;
  available: boolean;
  /** 首振りできるか（HA がそう言っている） */
  panTilt: boolean;
  /** 首振りを、元の向き（真ん中）に戻せるか */
  panTiltHome: boolean;
};

/**
 * HA にある機器（電球・センサー・カメラなど）。`cameraEntityIds` は、その機器の camera.* のエンティティ、
 * `switchEntityIds` は light.*・switch.* のエンティティ（照明とスイッチは、switches が部屋に置く）。
 */
export type SourceDevice = {
  id: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  cameraEntityIds: string[];
  switchEntityIds: string[];
};

/** HA の WebRTC のつなぎから届く物。`error` の後は、何も届かない。 */
export type SourceSignal =
  | { type: "answer"; answer: string }
  | { type: "candidate"; candidate: IceCandidate }
  | { type: "error"; code: string; message: string };

/**
 * `startWebRtc` が断る時の訳（`code` を持つ Error で断る）。
 * home_assistant_unavailable＝HA につながっていない、camera_not_in_home_assistant＝HA にそのカメラが無い、
 * camera_stream_failed＝HA が、そのカメラの WebRTC を始められない、
 * camera_cannot_pan_tilt＝そのカメラは首振りできない、camera_pan_tilt_failed＝HA が首振りをしくじった。
 */
export const SOURCE_ERROR_CODES = [
  "home_assistant_unavailable",
  "camera_not_in_home_assistant",
  "camera_stream_failed",
  "camera_cannot_pan_tilt",
  "camera_pan_tilt_failed",
] as const;
export type SourceErrorCode = (typeof SOURCE_ERROR_CODES)[number];

export type CameraPorts = {
  homeAssistant: {
    /** api と HA のつながり */
    readonly status: HomeAssistantStatus;
    /** HA にあるカメラ */
    cameras(): SourceCamera[];
    /** HA にある機器（読めない時は空） */
    devices(): SourceDevice[];
    /** つながりか、カメラか機器の一覧が変わった時に呼ぶ。返る関数で、やめる */
    onChange(listener: () => void): () => void;
    /** 首振り（その向きへ、決まった幅だけ）。断る時は `code` を持つ Error */
    panTilt(entityId: string, direction: CameraPanTiltMove): Promise<void>;
    /** 画面の offer で、HA の WebRTC のつなぎを始める。返る物の `close` で閉じる */
    startWebRtc(
      entityId: string,
      offer: string,
      onEvent: (event: SourceSignal) => void,
    ): Promise<{ close(): Promise<void> }>;
  };
};
