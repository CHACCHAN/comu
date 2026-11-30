// homeassistant: api と Home Assistant（HA）のつながり。HA に触るのは、このモジュールだけ
// （ライブラリは、公式の home-assistant-js-websocket。HA の WebSocket の API を使う）。
// ほかのモジュールは、ここの型で、ports から使う（中身は app.ts が渡す）。
import type { CameraPanTiltMove, HomeAssistantStatus, IceCandidate } from "@comu/shared";

/** HA にあるカメラ（camera.* のエンティティ）。 */
export type HomeAssistantCamera = {
  entityId: string;
  /** friendly_name（無ければ、エンティティ） */
  name: string;
  /** HA で、いま使えるか（状態が unavailable・unknown でない） */
  available: boolean;
  /**
   * 首振りできるか。ONVIF の連携のカメラで、HA の診断（diagnostics）が、そのカメラのプロファイルに PTZ
   * （RelativeMove か ContinuousMove）があると言っている時だけ true。診断を読めない時（トークンが管理者でない）は false。
   */
  panTilt: boolean;
  /**
   * 首振りを、元の向き（真ん中）に戻せるか。首振りできて、診断が、そのプロファイルで AbsoluteMove（向きを数で決めて動かす）が
   * できると言っている時だけ true（HA の onvif.ptz の AbsoluteMove に、向きを渡さないと、真ん中＝pan 0・tilt 0 へ動く）。
   */
  panTiltHome: boolean;
};

/**
 * HA にある機器（デバイスの登録簿の 1 つ）。サービス（entry_type が service。天気・日の出など）と、
 * 止めてある機器（disabled_by がある）は入れない。
 */
export type HomeAssistantDevice = {
  /** HA の機器の id */
  id: string;
  /** name_by_user か name。どちらも無ければ型番、それも無ければ id */
  name: string;
  manufacturer: string | null;
  model: string | null;
  /** この機器にある camera.* のエンティティ（エンティティの登録簿から。止めてある物は入れない） */
  cameraEntityIds: string[];
};

/** HA の WebRTC のつなぎから届く物。 */
export type WebRtcEvent =
  | { type: "answer"; answer: string }
  | { type: "candidate"; candidate: IceCandidate }
  /** HA が断った・HA とのつながりが切れた。この後は、何も届かない */
  | { type: "error"; code: string; message: string };

export type WebRtcSession = {
  /** 閉じる（HA の側の WebRTC のつなぎも閉じる）。何度呼んでもよい */
  close: () => Promise<void>;
};

/** WebRTC のつなぎを始められない時の訳。 */
export type HomeAssistantErrorCode =
  /** HA につながっていない（入っていない・届かない・トークンが断られた） */
  | "home_assistant_unavailable"
  /** HA に、そのカメラが無い */
  | "camera_not_in_home_assistant"
  /** HA が、そのカメラの WebRTC を始められない（WebRTC に対応していない・カメラに届かないなど） */
  | "camera_stream_failed"
  /** そのカメラは首振りできない（panTilt が false）。元の向きへは、panTiltHome が false */
  | "camera_cannot_pan_tilt"
  /** HA が、首振りを断った・しくじった */
  | "camera_pan_tilt_failed";

export type HomeAssistant = {
  /** いまのつながり */
  readonly status: HomeAssistantStatus;
  /** HA にあるカメラ（つながっていない間は、最後に知っていた物。初めは空） */
  cameras: () => HomeAssistantCamera[];
  /**
   * HA にある機器（つながっていない間は、最後に知っていた物。初めは空）。
   * HA のトークンが登録簿を読めない（断られた）時は、空のまま（カメラは、それでも使える）。
   */
  devices: () => HomeAssistantDevice[];
  /**
   * つながり（status）か、カメラの一覧（entityId・name・available・panTilt）か、機器の一覧（devices の中身）が変わった時に呼ぶ。
   * カメラの状態（idle・streaming など）が変わっただけでは呼ばない。返る関数で、やめる。
   */
  onChange: (listener: () => void) => () => void;
  /**
   * WebRTC のつなぎを始める（HA の `camera/webrtc/offer`）。offer は画面が作った SDP。
   * answer・候補・失敗は `onEvent` に届く。始められない時は `HomeAssistantError` で断る。
   */
  startWebRtc: (
    entityId: string,
    offer: string,
    onEvent: (event: WebRtcEvent) => void,
  ) => Promise<WebRtcSession>;
  /**
   * 首振り（HA の `onvif.ptz` を呼ぶ）。1 回で、その向きへ決まった幅だけ動かす。`home` は、元の向き（真ん中）へ戻す。
   * 動かせない時は `HomeAssistantError`（home_assistant_unavailable・camera_not_in_home_assistant・
   * camera_cannot_pan_tilt・camera_pan_tilt_failed）で断る。
   */
  panTilt: (entityId: string, direction: CameraPanTiltMove) => Promise<void>;
  /** つながりを閉じ、つなぎ直しもやめる（開いている WebRTC のつなぎは、error で終わる） */
  stop: () => void;
};
