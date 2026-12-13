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
  /** この機器にある light.*・switch.* のエンティティ（エンティティの登録簿から。止めてある物は入れない） */
  switchEntityIds: string[];
};

/** HA にある照明かスイッチ（light.*・switch.* のエンティティ）。 */
export type HomeAssistantSwitch = {
  entityId: string;
  /** friendly_name（無ければ、エンティティ） */
  name: string;
  /** HA で、いま使えるか（状態が unavailable・unknown でない） */
  available: boolean;
  /** 点いているか（状態が on） */
  on: boolean;
};

/** HA にある天気（weather.* のエンティティ）。 */
export type HomeAssistantWeatherSource = {
  entityId: string;
  /** friendly_name（無ければ、エンティティ） */
  name: string;
  /** HA で、いま使えるか（状態が unavailable・unknown でない） */
  available: boolean;
};

/** 予報の 1 つ（日ごとの 1 日か、時間ごとの 1 時間）。HA が出さない物は null。 */
export type HomeAssistantForecastEntry = {
  /** その予報の時（ISO。時差つき） */
  datetime: string;
  /** HA の天気の言葉（sunny・rainy など） */
  condition: string | null;
  /** 気温（℃）。日ごとの予報では、いちばん高い気温 */
  temperature: number | null;
  /** いちばん低い気温（℃。日ごとの予報だけ） */
  templow: number | null;
  /** 降水確率（%） */
  precipitationProbability: number | null;
  /** 雨の量（mm） */
  precipitation: number | null;
  /** 風の速さ（m/秒） */
  windSpeed: number | null;
};

/**
 * HA の天気の、いまの様子と予報。単位は、HA の設定に関わらず、℃・mm・m/秒にそろえて渡す。
 * エンティティの属性は、ここに書いた物のほかは、外へ出さない。
 */
export type HomeAssistantForecast = {
  entityId: string;
  name: string;
  /** HA の時計（IANA の名前。Asia/Tokyo など）。分からなければ null */
  timeZone: string | null;
  current: {
    /** HA の天気の言葉（エンティティの状態） */
    condition: string;
    /** 気温（℃）。HA が出していなければ null */
    temperature: number | null;
  };
  /** 日ごとの予報（HA が出す順＝きょうから）。その天気が日ごとの予報を出せなければ、空 */
  daily: HomeAssistantForecastEntry[];
  /** 時間ごとの予報（いまから）。出せなければ、空 */
  hourly: HomeAssistantForecastEntry[];
  /** 日の出・日の入り（HA の sun.sun）。HA に無ければ null */
  sun: {
    /** いま、日が出ているか */
    aboveHorizon: boolean;
    /** 次の日の出・日の入り（ISO）。分からなければ null */
    nextRising: string | null;
    nextSetting: string | null;
  } | null;
};

/** HA にあるニュースのフィード（feedreader の連携の、event.* のエンティティ。1 つのフィードに 1 つ）。 */
export type HomeAssistantFeed = {
  entityId: string;
  /** friendly_name（無ければ、エンティティ） */
  name: string;
  /** HA で、いま使えるか（状態が unavailable でない。unknown は、まだ記事が来ていないだけ） */
  available: boolean;
};

/**
 * feedreader が届けた記事の 1 つ。決めた所だけを、長さを切って渡す（記事へのリンクは、渡さない）。
 * 同じ記事が、2 度届くことがある（知らせと、エンティティの状態の両方・つなぎ直した時）。
 */
export type HomeAssistantHeadline = {
  /** どのフィードの物か（event.* のエンティティ） */
  feedEntityId: string;
  /** 見出し（500 字まで） */
  title: string;
  /** 記事の説明（HTML のこともある。8000 字まで）。無ければ null */
  description: string | null;
  /** 書いた所（フィードが記事ごとに付ける source。100 字まで）。無ければ null */
  source: string | null;
  /** 記事の時（ISO）。分からなければ null */
  publishedAt: string | null;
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

/** HA に頼んだ事（WebRTC のつなぎ・首振り・カメラの 1 枚・予報・点ける・消す）を断る時の訳。 */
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
  | "camera_pan_tilt_failed"
  /** HA が、そのカメラの 1 枚（いまの絵）を出せない（断った・答えない・カメラに届かない） */
  | "camera_snapshot_failed"
  /** HA に、その天気が無い */
  | "weather_not_in_home_assistant"
  /** HA が、その天気の予報を出せなかった（断った・答えない・予報が無い） */
  | "weather_forecast_failed"
  /** HA に、その照明・スイッチが無い */
  | "switch_not_in_home_assistant"
  /** HA が、点ける・消すを断った・しくじった・答えない。HA で使えない（unavailable）物も */
  | "switch_failed";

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
  /** HA にある照明とスイッチ（名前の順。つながっていない間は、最後に知っていた物。初めは空） */
  switches: () => HomeAssistantSwitch[];
  /**
   * つながり（status）か、照明とスイッチの一覧（entityId・name・available・on）が変わった時に呼ぶ。
   * onChange とは別（点ける・消すたびに、カメラやホームの画面を取り直させないため）。返る関数で、やめる。
   */
  onSwitchesChange: (listener: () => void) => () => void;
  /**
   * 点ける（true）・消す（false）。HA の `light.turn_on`・`switch.turn_off` などを呼び、HA が受け取るのを待つ。
   * 断る時は `HomeAssistantError`（home_assistant_unavailable・switch_not_in_home_assistant・switch_failed）。
   */
  turn: (entityId: string, on: boolean) => Promise<void>;
  /** HA にある天気（つながっていない間は、最後に知っていた物。初めは空） */
  weatherSources: () => HomeAssistantWeatherSource[];
  /**
   * その天気の、いまの様子と予報（HA の `weather.get_forecasts`。頼むたびに、HA に尋ねる）。
   * 出せない時は `HomeAssistantError`（home_assistant_unavailable・weather_not_in_home_assistant・
   * weather_forecast_failed）で断る。
   */
  weatherForecast: (entityId: string) => Promise<HomeAssistantForecast>;
  /** HA にあるニュースのフィード（つながっていない間は、最後に知っていた物。初めは空） */
  newsFeeds: () => HomeAssistantFeed[];
  /**
   * feedreader が記事を届けた時に呼ぶ（つながった時と、フィードのエンティティが変わった時は、そのフィードの、いちばん新しい記事も）。
   * HA の知らせ（新しい記事ごと）を受けるには、管理者のトークンが要る。受けられない時は、いちばん新しい記事だけが届く。返る関数で、やめる。
   */
  onHeadlines: (listener: (headlines: HomeAssistantHeadline[]) => void) => () => void;
  /**
   * つながり（status）か、カメラの一覧（entityId・name・available・panTilt）か、機器の一覧（devices の中身）か、
   * 天気の一覧・ニュースのフィードの一覧（entityId・name・available）が変わった時に呼ぶ。
   * カメラの状態（idle・streaming など）や、天気（晴れ・気温）が変わっただけでは呼ばない。
   * 照明とスイッチの一覧（点いているか）は、ここでは知らせない（onSwitchesChange）。返る関数で、やめる。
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
  /**
   * カメラの、いまの 1 枚（HA の REST の `GET /api/camera_proxy/<entity_id>`）。絵の中身（ふつうは JPEG）を返す。
   * 取れない時は `HomeAssistantError`（home_assistant_unavailable・camera_not_in_home_assistant・camera_snapshot_failed）で断る。
   */
  cameraSnapshot: (entityId: string) => Promise<Uint8Array>;
  /**
   * stop() の後に、また、つなぎ始める（api を止めて、また始める時。試験）。初めのつなぎを試し終えるまで待つ
   * （つながらなければ、つなぎ直し続ける）。止めていなければ、何もしない。作った時は、もう、つなぎ始めているので、呼ばなくてよい
   */
  start: () => Promise<void>;
  /** つながりを閉じ、つなぎ直しもやめる（開いている WebRTC のつなぎは、error で終わる。start() で、また始められる） */
  stop: () => void;
};
