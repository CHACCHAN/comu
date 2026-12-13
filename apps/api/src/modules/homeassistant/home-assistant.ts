// HA とのつながり（つなぎ続ける・カメラの一覧・WebRTC のつなぎの取り次ぎ・首振り・照明とスイッチ）。
// - HA が無い・届かない・トークンを断られた時も、api は止めない（ここから外へ例外を出さない）。トークンは、ログに書かない
// - 初めてつながるまでは、自分で間を空けてつなぎ直す。つながった後は、ライブラリのつなぎ直しに任せる
//   （ライブラリは、トークンを断られると、やめる。その時は、また自分でつなぎ直す）
// - カメラの一覧は、エンティティの購読（subscribe_entities）から、camera.* だけを entityId・name・available に直し、
//   首振り（panTilt）を付けて持つ。属性は、外へ出さない（本物の HA は、属性にカメラのアクセストークンを入れている）
// - 機器の一覧は、機器とエンティティの登録簿（config/device_registry/list・config/entity_registry/list）から作る。
//   つながるたびに読み、登録簿が変わった知らせ（device_registry_updated・entity_registry_updated）が来たら、
//   少し待ってまとめて読み直す。読めない（トークンの利用者に許されていない・古い HA）時は、空のまま（カメラは使える）
// - 照明とスイッチの一覧は、同じ購読から、light.*・switch.* だけを entityId・name・available・on に直して持つ。
//   変わった時は、onChange でなく onSwitchesChange で知らせる（点ける・消すたびに、カメラやホームを取り直させない）。
//   点ける・消すは、HA のサービス（light.turn_on・switch.turn_off など）を呼ぶ。HA は、使えない物・無い物への
//   呼び出しを、黙って飛ばして成功を返すので、頼む前に、一覧で確かめて断る
// - 天気の一覧は、同じ購読から、weather.* だけを entityId・name・available に直して持つ。予報は、頼まれるたびに
//   HA の `weather.get_forecasts`（call_service に return_response を付ける）に尋ね、単位をそろえて渡す（weather.ts）
// - ニュースのフィード（feedreader の event.*）も、同じ購読から一覧にする。記事は、HA の知らせ（subscribe_events の
//   feedreader。新しい記事ごと。管理者のトークンだけ）と、フィードのエンティティの状態（いちばん新しい記事）から、
//   決めた所だけを取り出して、onHeadlines に渡す（news.ts）。どのフィードの知らせかは、登録簿の機器の URL で見分ける
// - 首振り（panTilt）は、登録簿を読むたびと、ONVIF のカメラが使えるようになった時に確かめ直す。
//   ONVIF の連携のカメラ（エンティティの登録簿の platform が onvif）だけ、その設定（config entry）の診断
//   （REST の /api/diagnostics/config_entry/<id>。管理者のトークンだけが読める）を読み、そのカメラのプロファイルに
//   PTZ があるかを見る（HA の onvif.ptz は、動かせないカメラでも、ログに書くだけで成功を返すので、先に知っておく）。
//   診断を読めない時は、首振りできないとする（カメラは使える）
import {
  type CameraPanTiltMove,
  type HomeAssistantStatus,
  type IceCandidate,
  iceCandidateSchema,
} from "@comu/shared";
import {
  type Connection,
  callService,
  createConnection,
  createLongLivedTokenAuth,
  ERR_INVALID_AUTH,
  getConfig,
  type HassEntityStates,
  isConnectionLost,
  subscribeEntityStates,
} from "home-assistant-js-websocket";
import {
  FEEDREADER,
  feedUrlsOf,
  headlineOfEntity,
  headlineOfEvent,
  isFeed,
  newsFeedsOf,
} from "./news";
import type {
  HomeAssistant,
  HomeAssistantCamera,
  HomeAssistantDevice,
  HomeAssistantErrorCode,
  HomeAssistantFeed,
  HomeAssistantForecast,
  HomeAssistantHeadline,
  HomeAssistantSwitch,
  HomeAssistantWeatherSource,
  WebRtcEvent,
  WebRtcSession,
} from "./types";
import {
  currentOf,
  type ForecastKind,
  forecastEntriesOf,
  forecastKindsOf,
  nameOf,
  sunOf,
  unitsOf,
  weatherSourcesOf,
} from "./weather";

/** つなげない時、つなぎ直すまでの長さ（失敗するたびに倍。上限まで）。 */
const RETRY_MS = { first: 1_000, max: 30_000 } as const;
/** トークンを断られた時、もう一度試すまでの長さ（HA の画面で、トークンを作り直すかもしれない）。 */
const AUTH_RETRY_MS = 60_000;
/** offer を送ってから、HA の結果を待つ長さ。 */
const OFFER_TIMEOUT_MS = 10_000;
/** HA で、カメラ・照明・スイッチが使えない状態。 */
const UNAVAILABLE_STATES = new Set(["unavailable", "unknown"]);
/** 登録簿が変わった知らせから、読み直すまでの長さ（続けて来る知らせを、1 度の読み直しにまとめる）。 */
const REGISTRY_DELAY_MS = 500;
/** 登録簿が変わった知らせ（HA の知らせの種類）。 */
const REGISTRY_EVENTS = ["device_registry_updated", "entity_registry_updated"] as const;
/** HA の診断を読むのを、待つ長さ。 */
const DIAGNOSTICS_TIMEOUT_MS = 10_000;
/** 予報（weather.get_forecasts）を頼んでから、HA の結果を待つ長さ。 */
const FORECAST_TIMEOUT_MS = 10_000;
/** 首振りを頼んでから、HA の結果を待つ長さ（ContinuousMove は、止めるまで答えない）。 */
const PAN_TILT_TIMEOUT_MS = 10_000;
/** カメラの 1 枚を頼んでから、諦めるまでの長さ（HA は、カメラが答えるまで待つ）。 */
const SNAPSHOT_TIMEOUT_MS = 10_000;
/** カメラの 1 枚の、大きさの上限（これより大きい物は、絵でないか、壊れている）。 */
const SNAPSHOT_MAX_BYTES = 16 * 1024 * 1024;
/**
 * RelativeMove で、1 回に動かす幅（HA の distance。初めの値と同じ）。ONVIF の決まりの空間では、
 * 端から端が 2（-1〜1）なので、1 回で、動ける幅の 5% ほど。
 */
const RELATIVE_MOVE_DISTANCE = 0.1;
/**
 * RelativeMove で動く速さ（0〜1）。HA は、speed を渡さないと、RelativeMove をカメラへ送れない
 * （HA の ONVIF の client が「Speed が要る」と断る。HA 2026.11 で確かめた）ので、必ず渡す。
 */
const RELATIVE_MOVE_SPEED = 0.5;
/**
 * ContinuousMove の速さ（HA は distance を速さにする。-1〜1 の半分）と、止めるまでの秒（HA が、この後で Stop を送る）。
 * 1 回で、少しだけ動く（動く幅は、カメラの速さで違う）。HA の continuous_duration は 1 秒まで。
 */
const CONTINUOUS_MOVE_SPEED = 0.5;
const CONTINUOUS_MOVE_SECONDS = 0.3;
/** 元の向きへ戻る速さ（0〜1）。遠くから戻ることもあるので、1 歩の時より速くする。 */
const HOME_MOVE_SPEED = 1;
/** 点ける・消すを頼んでから、HA の結果を待つ長さ（HA は、照明やスイッチが受け取るまで答えない）。 */
const TURN_TIMEOUT_MS = 10_000;
/** 照明とスイッチ（HA のドメイン）。 */
const SWITCH_DOMAINS = ["light", "switch"] as const;

export class HomeAssistantError extends Error {
  readonly code: HomeAssistantErrorCode;

  constructor(code: HomeAssistantErrorCode, message: string) {
    super(message);
    this.name = "HomeAssistantError";
    this.code = code;
  }
}

export type HomeAssistantOptions = {
  /** HA の URL（`http://homeassistant.local:8123` など）。無ければ、つながない */
  url?: string;
  /** HA の、長く使えるアクセストークン。無ければ、つながない */
  token?: string;
  /** つなぎ直すまでの長さを、全部この長さにする（試験で、速く回すため） */
  retryMs?: number;
  /** 登録簿が変わった知らせから、読み直すまでの長さ（試験で、速く回すため）。省けば REGISTRY_DELAY_MS */
  registryDelayMs?: number;
};

/** 首振りの動かし方（HA の onvif.ptz の move_mode）。 */
type PanTiltMode = "RelativeMove" | "ContinuousMove";

/** 首振りできるカメラの、動かし方と、元の向きへ戻せるか（AbsoluteMove ができる）。 */
type PanTiltWay = { mode: PanTiltMode; home: boolean };

/** ONVIF の連携のカメラのエンティティ（エンティティの登録簿から）。 */
type OnvifCamera = {
  entityId: string;
  /** そのカメラの、HA の設定（config entry）の id。診断は、これごとに読む */
  configEntryId: string;
  /** `<MAC か製造番号>#<プロファイルの token>` */
  uniqueId: string;
};

/** ONVIF の連携の診断から読んだ、PTZ の所だけ。 */
type OnvifDiagnostics = {
  /** 機器に PTZ のサービスがある */
  ptz: boolean;
  profiles: {
    token: string;
    ptz: { relative: boolean; continuous: boolean; absolute: boolean } | null;
  }[];
};

/** 開いている WebRTC のつなぎ（中だけで使う）。 */
type OpenSession = {
  conn: Connection;
  /** HA から届いた物 */
  receive: (message: unknown) => void;
  /** HA の側の購読ができた（startWebRtc が返る）。溜めていた物は、この後で渡す */
  started: (unsubscribe: () => Promise<void>) => void;
  /** 始められなかった。何も渡さずに捨てる */
  discard: () => void;
  /** error を渡して終える（つながりが切れた・stop） */
  fail: (code: string, message: string) => void;
  close: () => Promise<void>;
};

export function createHomeAssistant(options: HomeAssistantOptions): HomeAssistant {
  const url = (options.url ?? "").trim().replace(/\/+$/, "");
  const token = (options.token ?? "").trim();
  const configured = url !== "" && token !== "";
  const retry =
    options.retryMs === undefined
      ? { first: RETRY_MS.first, max: RETRY_MS.max, auth: AUTH_RETRY_MS }
      : { first: options.retryMs, max: options.retryMs, auth: options.retryMs };

  let status: HomeAssistantStatus = configured ? "connecting" : "unconfigured";
  /** エンティティの購読から作った、カメラの一覧（panTilt・panTiltHome の無い物） */
  let entityCameras: Omit<HomeAssistantCamera, "panTilt" | "panTiltHome">[] = [];
  /** 首振りできるカメラと、その動かし方（登録簿と診断から。エンティティの購読とは別に届く） */
  let panTiltModes = new Map<string, PanTiltWay>();
  /** 外へ渡すカメラの一覧（entityCameras に panTilt を付けた物） */
  let cameras: HomeAssistantCamera[] = [];
  let camerasKey = JSON.stringify(cameras);
  let devices: HomeAssistantDevice[] = [];
  let devicesKey = JSON.stringify(devices);
  let switches: HomeAssistantSwitch[] = [];
  let switchesKey = JSON.stringify(switches);
  /** 照明とスイッチ（点いているか）か、つながりが変わった時に知らせる先（onChange とは別） */
  const switchListeners = new Set<() => void>();
  /** 最後に届いた、エンティティの全部（天気のいまの様子・日の出を読む。外へは、そのままでは出さない） */
  let entityStates: HassEntityStates = {};
  let weatherSources: HomeAssistantWeatherSource[] = [];
  let weatherSourcesKey = JSON.stringify(weatherSources);
  /** HA の時計（つながるたびに読む。読めなければ null） */
  let timeZone: string | null = null;
  let newsFeeds: HomeAssistantFeed[] = [];
  let newsFeedsKey = JSON.stringify(newsFeeds);
  /** フィードのエンティティの、最後に見た状態（変わった時だけ、いちばん新しい記事を渡す） */
  const feedStates = new Map<string, string>();
  /** フィードの URL → event.* のエンティティ（登録簿から。知らせが、どのフィードの物かを見分ける） */
  let feedUrls = new Map<string, string>();
  /** 記事の知らせを受けられないことを、ログに書いた（受けられるようになるまで、もう書かない） */
  let feedEventsWarned = false;
  const headlineListeners = new Set<(headlines: HomeAssistantHeadline[]) => void>();
  const registryDelayMs = options.registryDelayMs ?? REGISTRY_DELAY_MS;
  /** 登録簿の知らせをまとめて、読み直すまでの待ち */
  let registryTimer: ReturnType<typeof setTimeout> | null = null;
  /** 登録簿を読み始めた数（後から読み始めた物の答えだけを使う） */
  let registryReads = 0;
  /** 登録簿を使えないことを、ログに書いた（読めるようになるまで、もう書かない） */
  let registryWarned = false;
  /** 診断を読めないことを、ログに書いた設定（config entry）の id（読めるようになるまで、もう書かない） */
  const diagnosticsWarned = new Set<string>();
  /** 最後に読んだ登録簿で、ONVIF の連携のカメラだったエンティティ */
  let onvifEntityIds = new Set<string>();
  const listeners = new Set<() => void>();
  const sessions = new Set<OpenSession>();
  let connection: Connection | null = null;
  let dialing = false;
  let stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryMs = retry.first;

  function notify(): void {
    call(listeners);
  }

  function notifySwitches(): void {
    call(switchListeners);
  }

  /** 知らせる先を、全部呼ぶ（1 つが失敗しても、ほかは呼ぶ）。止めた後は、呼ばない。 */
  function call(targets: Set<() => void>): void {
    if (stopped) return;
    for (const listener of [...targets]) {
      try {
        listener();
      } catch (error) {
        console.error("homeassistant: 変わったことを知らせた先で、失敗した", error);
      }
    }
  }

  function setStatus(next: HomeAssistantStatus): void {
    if (stopped || status === next) return;
    const before = status;
    status = next;
    if (next === "unreachable") {
      console.warn("homeassistant: HA に届かない。つなぎ直し続ける");
    } else if (next === "auth_failed") {
      console.warn("homeassistant: HA にトークンを断られた。間を空けて、試し続ける");
    } else if (next === "connected" && before !== "connecting") {
      console.log("homeassistant: HA に、つながった");
    }
    notify();
    notifySwitches();
  }

  function setCameras(entities: HassEntityStates): void {
    const wasAvailable = new Map(
      entityCameras.map((camera) => [camera.entityId, camera.available]),
    );
    entityCameras = camerasOf(entities);
    // ONVIF のカメラが使えるようになった（HA の連携が、カメラにつながった）時は、首振りを確かめ直す。
    // つながるまでは診断を読めず、つながっても登録簿は変わらない（登録簿の知らせは来ない）ので
    const back = entityCameras.some(
      (camera) =>
        camera.available &&
        wasAvailable.get(camera.entityId) === false &&
        onvifEntityIds.has(camera.entityId),
    );
    if (back && connection !== null) readRegistriesLater(connection);
    refreshCameras();
  }

  /** 照明とスイッチの一覧を作り直す。一覧（名前・使えるか・点いているか）が変わった時だけ、知らせる。 */
  function setSwitches(entities: HassEntityStates): void {
    const next = switchesOf(entities);
    const key = JSON.stringify(next);
    if (key === switchesKey) return;
    switches = next;
    switchesKey = key;
    notifySwitches();
  }

  function setWeatherSources(entities: HassEntityStates): void {
    const next = weatherSourcesOf(entities);
    const key = JSON.stringify(next);
    if (key === weatherSourcesKey) return;
    weatherSources = next;
    weatherSourcesKey = key;
    notify();
  }

  function setNewsFeeds(entities: HassEntityStates): void {
    const next = newsFeedsOf(entities);
    const key = JSON.stringify(next);
    if (key === newsFeedsKey) return;
    newsFeeds = next;
    newsFeedsKey = key;
    notify();
  }

  function sendHeadlines(headlines: HomeAssistantHeadline[]): void {
    if (stopped || headlines.length === 0) return;
    for (const listener of [...headlineListeners]) {
      try {
        listener(headlines.map((headline) => ({ ...headline })));
      } catch (error) {
        console.error("homeassistant: 記事を渡した先で、失敗した", error);
      }
    }
  }

  /** フィードのエンティティが変わった（新しい記事が来た）時に、そのいちばん新しい記事を渡す。初めて見た時も渡す。 */
  function watchFeedStates(entities: HassEntityStates): void {
    const fresh: HomeAssistantHeadline[] = [];
    const seen = new Set<string>();
    for (const entity of Object.values(entities)) {
      if (!isFeed(entity)) continue;
      seen.add(entity.entity_id);
      if (feedStates.get(entity.entity_id) === entity.state) continue;
      feedStates.set(entity.entity_id, entity.state);
      const headline = headlineOfEntity(entity);
      if (headline !== null) fresh.push(headline);
    }
    for (const entityId of [...feedStates.keys()]) {
      if (!seen.has(entityId)) feedStates.delete(entityId);
    }
    sendHeadlines(fresh);
  }

  /** feedreader の知らせ（新しい記事ごと）を購読する。ソケットが変わるたびに、し直す。 */
  function watchFeedEvents(conn: Connection): void {
    conn
      .subscribeMessage<{ data?: unknown }>(
        (event) => {
          if (connection !== conn) return;
          const headline = headlineOfEvent(event?.data, feedUrls);
          if (headline !== null) sendHeadlines([headline]);
        },
        { type: "subscribe_events", event_type: FEEDREADER },
        { resubscribe: false },
      )
      .then(() => {
        feedEventsWarned = false;
      })
      .catch((error: unknown) => {
        if (stopped || connection !== conn || isConnectionLost(error) || feedEventsWarned) return;
        feedEventsWarned = true;
        const code =
          typeof error === "object" && error !== null ? (error as { code?: unknown }).code : null;
        console.warn(
          `homeassistant: HA の feedreader の知らせを受けられない（${String(code ?? "?")}）。` +
            "フィードごとに、いちばん新しい記事だけを使う",
        );
      });
  }

  /** HA の設定から、時計（time_zone）を読む。読めなくても、困らない（予報の日付を、日本の時計で数える）。 */
  function readTimeZone(conn: Connection): void {
    getConfig(conn).then(
      (config) => {
        if (connection === conn && typeof config.time_zone === "string") {
          timeZone = config.time_zone;
        }
      },
      () => undefined,
    );
  }

  function setPanTiltModes(next: Map<string, PanTiltWay>): void {
    panTiltModes = next;
    refreshCameras();
  }

  /** エンティティの一覧と首振りを合わせて、外へ渡す一覧を作り直す。変わった時だけ知らせる。 */
  function refreshCameras(): void {
    const next = entityCameras.map((camera) => ({
      ...camera,
      panTilt: panTiltModes.has(camera.entityId),
      panTiltHome: panTiltModes.get(camera.entityId)?.home === true,
    }));
    const key = JSON.stringify(next);
    if (key === camerasKey) return;
    cameras = next;
    camerasKey = key;
    notify();
  }

  function setDevices(next: HomeAssistantDevice[]): void {
    const key = JSON.stringify(next);
    if (key === devicesKey) return;
    devices = next;
    devicesKey = key;
    notify();
  }

  // --- 機器の登録簿 ---

  /**
   * 登録簿が変わった知らせを購読する。ソケットが変わるたびに（つながるたびに）、新しく購読する
   * （ライブラリのつなぎ直しにも任せられるが、断られた購読は、黙って消える。ここなら、次につながった時にまた試せる）。
   */
  function watchRegistries(conn: Connection): void {
    for (const eventType of REGISTRY_EVENTS) {
      conn
        .subscribeMessage(
          () => {
            if (connection === conn) readRegistriesLater(conn);
          },
          { type: "subscribe_events", event_type: eventType },
          { resubscribe: false },
        )
        .catch((error: unknown) => {
          if (!stopped && connection === conn && !isConnectionLost(error)) warnRegistry(error);
        });
    }
  }

  /** 続けて来る知らせを、まとめて 1 度で読み直す（初めの知らせから registryDelayMs の後）。 */
  function readRegistriesLater(conn: Connection): void {
    if (stopped || registryTimer !== null) return;
    registryTimer = setTimeout(() => {
      registryTimer = null;
      if (connection === conn) void readRegistries(conn);
    }, registryDelayMs);
  }

  function cancelRegistryRead(): void {
    if (registryTimer !== null) clearTimeout(registryTimer);
    registryTimer = null;
  }

  /** 機器とエンティティの登録簿を読み、機器の一覧と、首振りできるカメラを作り直す。 */
  async function readRegistries(conn: Connection): Promise<void> {
    const read = ++registryReads;
    const current = () => !stopped && read === registryReads && connection === conn;
    let entries: [unknown, unknown];
    try {
      entries = await Promise.all([
        conn.sendMessagePromise<unknown>({ type: "config/device_registry/list" }),
        conn.sendMessagePromise<unknown>({ type: "config/entity_registry/list" }),
      ]);
    } catch (error) {
      // つながりが切れた時は、最後の一覧を持つ（つながり直したら、また読む）
      if (!current() || isConnectionLost(error)) return;
      warnRegistry(error);
      setDevices([]);
      // どのカメラが ONVIF の物か分からない
      onvifEntityIds = new Set();
      setPanTiltModes(new Map());
      return;
    }
    if (!current()) return;
    registryWarned = false;
    feedUrls = feedUrlsOf(entries[0], entries[1]);
    setDevices(devicesOf(entries[0], entries[1]));
    const onvif = onvifCamerasOf(entries[1]);
    onvifEntityIds = new Set(onvif.map((camera) => camera.entityId));
    await detectPanTilt(onvif, current);
  }

  /** 登録簿を使えないことを、1 行だけ書く（HA の訳の code だけ。トークンは書かない）。 */
  function warnRegistry(error: unknown): void {
    if (registryWarned) return;
    registryWarned = true;
    const code =
      typeof error === "object" && error !== null ? (error as { code?: unknown }).code : null;
    console.warn(
      `homeassistant: HA の機器の登録簿を使えない（${String(code ?? "?")}）。カメラは、それでも使える`,
    );
  }

  // --- 首振り ---

  /**
   * ONVIF のカメラの、首振りの動かし方を確かめる（診断は、設定ごとに 1 度だけ読む）。
   * 読み終えた時に `current()` でなければ（後から読み直した・切れた・止めた）、捨てる。
   */
  async function detectPanTilt(onvif: OnvifCamera[], current: () => boolean): Promise<void> {
    const entryIds = [...new Set(onvif.map((camera) => camera.configEntryId))];
    const diagnostics = new Map(
      await Promise.all(entryIds.map(async (id) => [id, await readDiagnostics(id)] as const)),
    );
    if (!current()) return;
    const modes = new Map<string, PanTiltWay>();
    for (const camera of onvif) {
      const way = panTiltWayOf(camera.uniqueId, diagnostics.get(camera.configEntryId) ?? null);
      if (way !== null) modes.set(camera.entityId, way);
    }
    setPanTiltModes(modes);
  }

  /** 設定（config entry）の診断を読む。読めない時は null（ログに 1 行。トークンは書かない）。 */
  async function readDiagnostics(configEntryId: string): Promise<OnvifDiagnostics | null> {
    let reason: string;
    try {
      const response = await fetch(
        `${url}/api/diagnostics/config_entry/${encodeURIComponent(configEntryId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(DIAGNOSTICS_TIMEOUT_MS),
        },
      );
      if (response.ok) {
        const diagnostics = onvifDiagnosticsOf(await response.json());
        if (diagnostics !== null) {
          diagnosticsWarned.delete(configEntryId);
          return diagnostics;
        }
        reason = "形が違う";
      } else {
        // 中身は読まずに捨てる
        await response.body?.cancel();
        reason =
          response.status === 401 || response.status === 403
            ? `${response.status}。HA の管理者のトークンが要る`
            : String(response.status);
      }
    } catch (error) {
      reason = error instanceof Error ? error.name : "?";
    }
    if (!stopped && !diagnosticsWarned.has(configEntryId)) {
      diagnosticsWarned.add(configEntryId);
      console.warn(
        `homeassistant: HA の診断（${configEntryId}）を読めない（${reason}）。そのカメラは、首振りできないとする`,
      );
    }
    return null;
  }

  async function panTilt(entityId: string, direction: CameraPanTiltMove): Promise<void> {
    const conn = connection;
    if (stopped || conn === null || status !== "connected") {
      throw new HomeAssistantError("home_assistant_unavailable", "HA につながっていない");
    }
    const camera = cameras.find((candidate) => candidate.entityId === entityId);
    if (camera === undefined) {
      throw new HomeAssistantError("camera_not_in_home_assistant", `HA に ${entityId} が無い`);
    }
    const way = panTiltModes.get(entityId);
    if (!camera.panTilt || way === undefined) {
      throw new HomeAssistantError("camera_cannot_pan_tilt", `${entityId} は首振りできない`);
    }
    if (direction === "home" && !way.home) {
      throw new HomeAssistantError("camera_cannot_pan_tilt", `${entityId} は元の向きに戻せない`);
    }
    try {
      await withTimeout(
        callService(conn, "onvif", "ptz", panTiltServiceData(way.mode, direction), {
          entity_id: entityId,
        }),
        PAN_TILT_TIMEOUT_MS,
        () => undefined,
      );
    } catch (error) {
      if (error instanceof TimeoutError) {
        throw new HomeAssistantError(
          "camera_pan_tilt_failed",
          `HA が ${entityId} の首振りに答えない`,
        );
      }
      if (isConnectionLost(error)) {
        throw new HomeAssistantError(
          "camera_pan_tilt_failed",
          `${entityId} の首振りの途中で、HA とのつながりが切れた`,
        );
      }
      const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
      throw new HomeAssistantError(
        "camera_pan_tilt_failed",
        `HA が ${entityId} を動かせない（${String(code ?? "?")}）: ${String(message ?? "")}`,
      );
    }
  }

  /** カメラの、いまの 1 枚。HA が、カメラから取って返す（HA の WebSocket ではなく、REST）。 */
  async function cameraSnapshot(entityId: string): Promise<Uint8Array> {
    if (stopped || connection === null || status !== "connected") {
      throw new HomeAssistantError("home_assistant_unavailable", "HA につながっていない");
    }
    if (!cameras.some((candidate) => candidate.entityId === entityId)) {
      throw new HomeAssistantError("camera_not_in_home_assistant", `HA に ${entityId} が無い`);
    }
    let reason: string;
    try {
      const response = await fetch(`${url}/api/camera_proxy/${encodeURIComponent(entityId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
      });
      if (response.ok) {
        const image = new Uint8Array(await response.arrayBuffer());
        if (image.length > 0 && image.length <= SNAPSHOT_MAX_BYTES) return image;
        reason = image.length === 0 ? "空" : "大きすぎる";
      } else {
        // 中身は読まずに捨てる
        await response.body?.cancel();
        reason = String(response.status);
      }
    } catch (error) {
      reason = error instanceof Error ? error.name : "?";
    }
    throw new HomeAssistantError(
      "camera_snapshot_failed",
      `HA が ${entityId} の絵を出せない（${reason}）`,
    );
  }

  // --- 照明とスイッチ ---

  async function turn(entityId: string, on: boolean): Promise<void> {
    const conn = connection;
    if (stopped || conn === null || status !== "connected") {
      throw new HomeAssistantError("home_assistant_unavailable", "HA につながっていない");
    }
    const target = switches.find((candidate) => candidate.entityId === entityId);
    if (target === undefined) {
      throw new HomeAssistantError("switch_not_in_home_assistant", `HA に ${entityId} が無い`);
    }
    // HA は、使えない物への turn_on・turn_off を、黙って飛ばして成功を返す。頼む前に断る
    if (!target.available) {
      throw new HomeAssistantError("switch_failed", `${entityId} は、HA で使えない`);
    }
    const domain = entityId.slice(0, entityId.indexOf("."));
    const service = on ? "turn_on" : "turn_off";
    try {
      await withTimeout(
        callService(conn, domain, service, undefined, { entity_id: entityId }),
        TURN_TIMEOUT_MS,
        () => undefined,
      );
    } catch (error) {
      if (isConnectionLost(error) || (error instanceof TimeoutError && status !== "connected")) {
        throw new HomeAssistantError(
          "home_assistant_unavailable",
          `${domain}.${service}（${entityId}）の途中で、HA とのつながりが切れた`,
        );
      }
      if (error instanceof TimeoutError) {
        throw new HomeAssistantError(
          "switch_failed",
          `HA が ${domain}.${service}（${entityId}）に答えない`,
        );
      }
      const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
      throw new HomeAssistantError(
        "switch_failed",
        `HA が ${domain}.${service}（${entityId}）を断った（${String(code ?? "?")}）: ${String(message ?? "")}`,
      );
    }
  }

  // --- 天気 ---

  async function weatherForecast(entityId: string): Promise<HomeAssistantForecast> {
    const conn = connection;
    if (stopped || conn === null || status !== "connected") {
      throw new HomeAssistantError("home_assistant_unavailable", "HA につながっていない");
    }
    const entity = entityId.startsWith("weather.") ? entityStates[entityId] : undefined;
    if (entity === undefined) {
      throw new HomeAssistantError("weather_not_in_home_assistant", `HA に ${entityId} が無い`);
    }
    const units = unitsOf(entity);
    const kinds = forecastKindsOf(entity);
    const ask = async (kind: ForecastKind | null) => {
      if (kind === null) return [];
      const result = await withTimeout(
        conn.sendMessagePromise({
          type: "call_service",
          domain: "weather",
          service: "get_forecasts",
          service_data: { type: kind },
          target: { entity_id: entityId },
          return_response: true,
        }),
        FORECAST_TIMEOUT_MS,
        () => undefined,
      );
      return forecastEntriesOf(result, entityId, kind, units);
    };
    try {
      const [daily, hourly] = await Promise.all([
        ask(kinds.daily),
        ask(kinds.hourly ? "hourly" : null),
      ]);
      return {
        entityId,
        name: nameOf(entity),
        timeZone,
        current: currentOf(entity, units),
        daily,
        hourly,
        sun: sunOf(entityStates),
      };
    } catch (error) {
      if (isConnectionLost(error) || (error instanceof TimeoutError && status !== "connected")) {
        throw new HomeAssistantError("home_assistant_unavailable", "HA とのつながりが切れた");
      }
      if (error instanceof TimeoutError) {
        throw new HomeAssistantError(
          "weather_forecast_failed",
          `HA が ${entityId} の予報に答えない`,
        );
      }
      const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
      throw new HomeAssistantError(
        "weather_forecast_failed",
        `HA が ${entityId} の予報を出せない（${String(code ?? "?")}）: ${String(message ?? "")}`,
      );
    }
  }

  // --- つなぎ続ける ---

  function dialLater(delayMs: number): void {
    if (stopped || retryTimer !== null) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void dial();
    }, delayMs);
  }

  async function dial(): Promise<void> {
    if (stopped || dialing || connection !== null) return;
    dialing = true;
    let conn: Connection;
    try {
      conn = await createConnection({ auth: createLongLivedTokenAuth(url, token), setupRetry: 0 });
    } catch (error) {
      dialing = false;
      if (error === ERR_INVALID_AUTH) {
        setStatus("auth_failed");
        dialLater(retry.auth);
      } else {
        setStatus("unreachable");
        dialLater(retryMs);
        retryMs = Math.min(retryMs * 2, retry.max);
      }
      return;
    }
    dialing = false;
    if (stopped) {
      conn.close();
      return;
    }
    adopt(conn);
  }

  function adopt(conn: Connection): void {
    connection = conn;
    retryMs = retry.first;
    // 切れた後は、ライブラリがつなぎ直す（その間の WebRTC のつなぎは、HA の側で終わっている）
    conn.addEventListener("disconnected", () => {
      if (connection !== conn) return;
      cancelRegistryRead();
      setStatus("unreachable");
      endSessions(conn, "HA とのつながりが切れた");
    });
    // つなぎ直した（ソケットが新しくなった）。登録簿の購読は前のソケットと一緒に消えたので、し直し、読み直す
    conn.addEventListener("ready", () => {
      if (connection !== conn) return;
      setStatus("connected");
      watchRegistries(conn);
      watchFeedEvents(conn);
      void readRegistries(conn);
      readTimeZone(conn);
    });
    // ライブラリが、つなぎ直すのをやめた（トークンを断られた）。自分でつなぎ直す
    conn.addEventListener("reconnect-error", (_conn, error) => {
      if (connection !== conn) return;
      connection = null;
      conn.close();
      cancelRegistryRead();
      const invalidAuth = error === ERR_INVALID_AUTH;
      setStatus(invalidAuth ? "auth_failed" : "unreachable");
      dialLater(invalidAuth ? retry.auth : retry.first);
    });
    subscribeEntityStates(conn, (entities) => {
      if (connection !== conn) return;
      entityStates = entities;
      setCameras(entities);
      setSwitches(entities);
      setWeatherSources(entities);
      setNewsFeeds(entities);
      watchFeedStates(entities);
    });
    watchRegistries(conn);
    watchFeedEvents(conn);
    void readRegistries(conn);
    readTimeZone(conn);
    setStatus("connected");
  }

  function endSessions(conn: Connection | null, message: string): void {
    for (const session of [...sessions]) {
      if (conn === null || session.conn === conn) {
        session.fail("home_assistant_disconnected", message);
      }
    }
  }

  // --- WebRTC のつなぎ ---

  function openSession(conn: Connection, onEvent: (event: WebRtcEvent) => void): OpenSession {
    /** startWebRtc が返る前に届いた物（返った後に渡す） */
    const queued: WebRtcEvent[] = [];
    let delivering = false;
    /** error を渡した。この後は、何も渡さない */
    let ended = false;
    /** 呼んだ側が閉じた・始められなかった。何も渡さない */
    let closed = false;
    let sessionId: string | null = null;
    let unsubscribe: (() => Promise<void>) | null = null;
    let released = false;

    function call(event: WebRtcEvent): void {
      if (closed) return;
      try {
        onEvent(event);
      } catch (error) {
        console.error("homeassistant: WebRTC の知らせを渡した先で、失敗した", error);
      }
    }

    function emit(event: WebRtcEvent): void {
      if (closed || ended) return;
      if (event.type === "error") {
        ended = true;
        sessions.delete(session);
        void release();
      }
      if (delivering) call(event);
      else queued.push(event);
    }

    /** HA の側のつなぎを閉じる（1 度だけ。失敗は捨てる）。 */
    async function release(): Promise<void> {
      if (released || unsubscribe === null) return;
      released = true;
      try {
        await unsubscribe();
      } catch {
        // HA の側で、もう無い・つながりが切れた
      }
    }

    const session: OpenSession = {
      conn,
      receive(message) {
        if (typeof message !== "object" || message === null) return;
        const event = message as Record<string, unknown>;
        if (event.type === "session" && typeof event.session_id === "string") {
          sessionId = event.session_id;
        } else if (event.type === "answer" && typeof event.answer === "string") {
          emit({ type: "answer", answer: event.answer });
        } else if (event.type === "candidate") {
          const candidate = candidateOf(event.candidate);
          if (candidate !== null) emit({ type: "candidate", candidate });
        } else if (event.type === "error") {
          const code = typeof event.code === "string" && event.code !== "" ? event.code : null;
          const text = typeof event.message === "string" ? event.message : "";
          console.warn(
            `homeassistant: HA が WebRTC のつなぎ（${sessionId ?? "?"}）を終えた（${code ?? "?"}）: ${text}`,
          );
          emit({ type: "error", code: code ?? "camera_stream_failed", message: text });
        }
      },
      started(unsubscribeFromHa) {
        unsubscribe = unsubscribeFromHa;
        if (closed || ended) void release();
        setTimeout(() => {
          delivering = true;
          for (const event of queued.splice(0)) call(event);
        }, 0);
      },
      discard() {
        closed = true;
        sessions.delete(session);
      },
      fail(code, message) {
        emit({ type: "error", code, message });
      },
      async close() {
        if (closed) return;
        closed = true;
        sessions.delete(session);
        await release();
      },
    };
    return session;
  }

  async function startWebRtc(
    entityId: string,
    offer: string,
    onEvent: (event: WebRtcEvent) => void,
  ): Promise<WebRtcSession> {
    const conn = connection;
    if (stopped || conn === null || status !== "connected") {
      throw new HomeAssistantError("home_assistant_unavailable", "HA につながっていない");
    }
    if (!cameras.some((camera) => camera.entityId === entityId)) {
      throw new HomeAssistantError("camera_not_in_home_assistant", `HA に ${entityId} が無い`);
    }
    const session = openSession(conn, onEvent);
    sessions.add(session);
    let unsubscribe: () => Promise<void>;
    try {
      unsubscribe = await withTimeout(
        conn.subscribeMessage(
          (message) => session.receive(message),
          { type: "camera/webrtc/offer", entity_id: entityId, offer },
          { resubscribe: false },
        ),
        OFFER_TIMEOUT_MS,
        // 待ちきれなかった後で始まった物は、すぐ閉じる
        (late) => void late().catch(() => undefined),
      );
    } catch (error) {
      session.discard();
      throw startErrorOf(error, entityId, status);
    }
    session.started(unsubscribe);
    return { close: () => session.close() };
  }

  if (configured) void dial();

  return {
    get status() {
      return status;
    },
    cameras: () => cameras.map((camera) => ({ ...camera })),
    devices: () =>
      devices.map((device) => ({
        ...device,
        cameraEntityIds: [...device.cameraEntityIds],
        switchEntityIds: [...device.switchEntityIds],
      })),
    switches: () => switches.map((item) => ({ ...item })),
    onSwitchesChange(listener) {
      switchListeners.add(listener);
      return () => {
        switchListeners.delete(listener);
      };
    },
    turn,
    weatherSources: () => weatherSources.map((source) => ({ ...source })),
    weatherForecast,
    newsFeeds: () => newsFeeds.map((feed) => ({ ...feed })),
    onHeadlines(listener) {
      headlineListeners.add(listener);
      return () => {
        headlineListeners.delete(listener);
      };
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    startWebRtc,
    panTilt,
    cameraSnapshot,
    async start() {
      if (!stopped) return;
      stopped = false;
      retryMs = retry.first;
      if (!configured) return;
      status = "connecting";
      await dial();
    },
    stop() {
      if (stopped) return;
      endSessions(null, "api が HA とのつながりを閉じた");
      stopped = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
      cancelRegistryRead();
      connection?.close();
      connection = null;
      if (configured) status = "unreachable";
    },
  };
}

/** HA のエンティティから、カメラの一覧を作る（名前の順。首振りは、別に付ける）。 */
function camerasOf(
  entities: HassEntityStates,
): Omit<HomeAssistantCamera, "panTilt" | "panTiltHome">[] {
  return Object.values(entities)
    .filter((entity) => entity.entity_id.startsWith("camera."))
    .map((entity) => {
      const friendlyName: unknown = entity.attributes.friendly_name;
      return {
        entityId: entity.entity_id,
        name:
          typeof friendlyName === "string" && friendlyName.trim() !== ""
            ? friendlyName
            : entity.entity_id,
        available: !UNAVAILABLE_STATES.has(entity.state),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ja") || a.entityId.localeCompare(b.entityId));
}

/** HA のエンティティから、照明とスイッチの一覧を作る（名前の順）。属性は、名前のほかは読まない。 */
function switchesOf(entities: HassEntityStates): HomeAssistantSwitch[] {
  return Object.values(entities)
    .filter((entity) => isSwitchEntity(entity.entity_id))
    .map((entity) => {
      const friendlyName: unknown = entity.attributes.friendly_name;
      const available = !UNAVAILABLE_STATES.has(entity.state);
      return {
        entityId: entity.entity_id,
        name:
          typeof friendlyName === "string" && friendlyName.trim() !== ""
            ? friendlyName
            : entity.entity_id,
        available,
        on: available && entity.state === "on",
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ja") || a.entityId.localeCompare(b.entityId));
}

/** 照明かスイッチのエンティティ（light.*・switch.*）か。 */
function isSwitchEntity(entityId: string): boolean {
  return SWITCH_DOMAINS.some((domain) => entityId.startsWith(`${domain}.`));
}

/**
 * 機器とエンティティの登録簿から、機器の一覧を作る（名前の順）。サービスと、止めてある機器は入れない。
 * 使うのは、決めた所（id・名前・作り手・型番と、カメラ・照明・スイッチのエンティティ）だけ。ほかは外へ出さない。
 */
function devicesOf(deviceEntries: unknown, entityEntries: unknown): HomeAssistantDevice[] {
  const camerasByDevice = new Map<string, string[]>();
  const switchesByDevice = new Map<string, string[]>();
  for (const entry of recordsOf(entityEntries)) {
    const entityId = entry.entity_id;
    const deviceId = entry.device_id;
    if (typeof entityId !== "string" || typeof deviceId !== "string") continue;
    if ((entry.disabled_by ?? null) !== null) continue;
    const byDevice = entityId.startsWith("camera.")
      ? camerasByDevice
      : isSwitchEntity(entityId)
        ? switchesByDevice
        : null;
    if (byDevice === null) continue;
    byDevice.set(deviceId, [...(byDevice.get(deviceId) ?? []), entityId]);
  }
  const devices: HomeAssistantDevice[] = [];
  for (const entry of recordsOf(deviceEntries)) {
    const id = entry.id;
    if (typeof id !== "string" || id === "") continue;
    if (entry.entry_type === "service" || (entry.disabled_by ?? null) !== null) continue;
    const model = textOf(entry.model);
    devices.push({
      id,
      name: textOf(entry.name_by_user) ?? textOf(entry.name) ?? model ?? id,
      manufacturer: textOf(entry.manufacturer),
      model,
      cameraEntityIds: (camerasByDevice.get(id) ?? []).sort(),
      switchEntityIds: (switchesByDevice.get(id) ?? []).sort(),
    });
  }
  return devices.sort((a, b) => a.name.localeCompare(b.name, "ja") || a.id.localeCompare(b.id));
}

/** エンティティの登録簿から、ONVIF の連携のカメラを選ぶ（止めてある物も入れる。状態が無いので、一覧には出ない）。 */
function onvifCamerasOf(entityEntries: unknown): OnvifCamera[] {
  const cameras: OnvifCamera[] = [];
  for (const entry of recordsOf(entityEntries)) {
    const {
      entity_id: entityId,
      platform,
      config_entry_id: configEntryId,
      unique_id: uniqueId,
    } = entry;
    if (typeof entityId !== "string" || !entityId.startsWith("camera.")) continue;
    if (platform !== "onvif") continue;
    if (typeof configEntryId !== "string" || configEntryId === "") continue;
    if (typeof uniqueId !== "string") continue;
    cameras.push({ entityId, configEntryId, uniqueId });
  }
  return cameras;
}

/**
 * ONVIF の連携の診断（`{ data: { device: { capabilities, profiles } } }`）から、PTZ の所だけを読む。
 * 形が違えば null。
 */
function onvifDiagnosticsOf(value: unknown): OnvifDiagnostics | null {
  const data = recordOf(recordOf(value)?.data);
  const device = recordOf(data?.device);
  if (device === null) return null;
  const profiles: OnvifDiagnostics["profiles"] = [];
  for (const profile of recordsOf(device.profiles)) {
    if (typeof profile.token !== "string" || profile.token === "") continue;
    const ptz = recordOf(profile.ptz);
    profiles.push({
      token: profile.token,
      ptz:
        ptz === null
          ? null
          : {
              relative: ptz.relative === true,
              continuous: ptz.continuous === true,
              absolute: ptz.absolute === true,
            },
    });
  }
  return { ptz: recordOf(device.capabilities)?.ptz === true, profiles };
}

/**
 * カメラの首振りの動かし方。HA の ONVIF のカメラは、プロファイルごとに 1 つのエンティティで、
 * unique_id は `<MAC か製造番号>#<プロファイルの token>`。そのプロファイルに RelativeMove があれば RelativeMove、
 * ContinuousMove だけなら ContinuousMove、PTZ が無ければ null。プロファイルが見つからない時は、機器に PTZ があれば
 * RelativeMove とする（HA の onvif.ptz の初めの動かし方）。元の向きへ戻せるのは、そのプロファイルに AbsoluteMove が
 * ある時だけ（プロファイルが見つからない時は、戻せないとする）。
 */
function panTiltWayOf(uniqueId: string, diagnostics: OnvifDiagnostics | null): PanTiltWay | null {
  if (diagnostics === null) return null;
  // token に # が入っていても合うように、後ろが合う物のうち、いちばん長い token を選ぶ
  const profile = diagnostics.profiles
    .filter((candidate) => uniqueId.endsWith(`#${candidate.token}`))
    .sort((a, b) => b.token.length - a.token.length)[0];
  if (profile === undefined) return diagnostics.ptz ? { mode: "RelativeMove", home: false } : null;
  const home = profile.ptz?.absolute === true;
  if (profile.ptz?.relative) return { mode: "RelativeMove", home };
  if (profile.ptz?.continuous) return { mode: "ContinuousMove", home };
  return null;
}

/**
 * HA の onvif.ptz に渡す物（向きは、左右なら pan、上下なら tilt）。
 * 元の向き（home）は、AbsoluteMove に向きを渡さない（HA は、pan・tilt・zoom を 0＝真ん中にして送る）。
 * AbsoluteMove も、speed が無いと、HA の中でしくじるので渡す。
 */
function panTiltServiceData(
  mode: PanTiltMode,
  direction: CameraPanTiltMove,
): Record<string, string | number> {
  if (direction === "home") return { move_mode: "AbsoluteMove", speed: HOME_MOVE_SPEED };
  const move: Record<string, string> =
    direction === "left" || direction === "right"
      ? { pan: direction === "left" ? "LEFT" : "RIGHT" }
      : { tilt: direction === "up" ? "UP" : "DOWN" };
  if (mode === "RelativeMove") {
    return {
      ...move,
      move_mode: mode,
      distance: RELATIVE_MOVE_DISTANCE,
      speed: RELATIVE_MOVE_SPEED,
    };
  }
  return {
    ...move,
    move_mode: mode,
    distance: CONTINUOUS_MOVE_SPEED,
    continuous_duration: CONTINUOUS_MOVE_SECONDS,
  };
}

/** オブジェクトなら、そのまま。違えば null。 */
function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 配列の中の、オブジェクトだけ（HA の答えの形が違っても、落ちないように）。 */
function recordsOf(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
  );
}

/** 前後の空白を除いた文字。文字でない・空なら null。 */
function textOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text === "" ? null : text;
}

/**
 * HA から届いた候補を、確かめて直す。形の違う物は null（捨てる）。
 * 古い HA（2024.11 ごろ）は、候補を文字だけで送る。画面の offer は映像の 1 本だけなので、0 番の m 行とする。
 */
function candidateOf(value: unknown): IceCandidate | null {
  const parsed = iceCandidateSchema.safeParse(
    typeof value === "string" ? { candidate: value, sdpMLineIndex: 0 } : value,
  );
  return parsed.success ? parsed.data : null;
}

/** offer を断られた訳を、HomeAssistantError にする（HA の言葉は、ログのために残す）。 */
function startErrorOf(
  error: unknown,
  entityId: string,
  status: HomeAssistantStatus,
): HomeAssistantError {
  if (isConnectionLost(error) || (error instanceof TimeoutError && status !== "connected")) {
    return new HomeAssistantError("home_assistant_unavailable", "HA とのつながりが切れた");
  }
  if (error instanceof TimeoutError) {
    return new HomeAssistantError("camera_stream_failed", `HA が ${entityId} の offer に答えない`);
  }
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return new HomeAssistantError(
    "camera_stream_failed",
    `HA が ${entityId} の WebRTC を始められない（${String(code ?? "?")}）: ${String(message ?? "")}`,
  );
}

class TimeoutError extends Error {}

/** `ms` の間に決まらなければ、TimeoutError で断る。その後で決まった物は `onLate` に渡す。 */
function withTimeout<T>(promise: Promise<T>, ms: number, onLate: (value: T) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      reject(new TimeoutError());
    }, ms);
    promise.then(
      (value) => {
        if (late) {
          onLate(value);
          return;
        }
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (late) return;
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
