// 試験と e2e のための、作り物の Home Assistant（HA）。本番では使わない。
// HA の WebSocket の API（/api/websocket）のうち、comu の api が使う所にだけ応える:
// 認証・エンティティの購読（subscribe_entities）・カメラの WebRTC（camera/webrtc/offer など）・
// 機器とエンティティの登録簿（config/device_registry/list・config/entity_registry/list）と、その変わりの知らせ
// （subscribe_events の device_registry_updated・entity_registry_updated）・サービスを呼ぶ（call_service。onvif.ptz と、
// 天気の予報 weather.get_forecasts と、照明とスイッチの turn_on・turn_off・toggle）・HA の設定（get_config。時計の名前を読むため）。
// 照明とスイッチ（light.*・switch.*）は、渡した物がエンティティに出る（省けば light.fake_lamp だけ）。点ける・消すと、
// 本物の HA と同じく、状態が変わった知らせを送ってから、結果を返す。
// 天気（weather.*）と、日の出・日の入り（sun.sun）と、ニュースのフィード（feedreader の event.*）は、渡した時だけ、エンティティに出る。
// フィードの新しい記事は、試験が publishFeed で届ける（本物と同じく、subscribe_events の feedreader の知らせで）。
// REST は、設定（config entry）の診断（/api/diagnostics/config_entry/<id>）と、カメラの 1 枚（/api/camera_proxy/<entity_id>。
// 絵は、試験が setCameraSnapshot で決める。作り物の絵は fakeCameraPicture）。首振りできるカメラ（ptz がある物）は、
// 本物の HA の ONVIF の連携のカメラのように、エンティティの登録簿と診断に出る。
// WebRTC の答え（answer と候補）は、映す側のページ（/peer）が開いていれば、そのページが作る（本物の映像が流れる）。
// 開いていなければ、決まった答え（CANNED_ANSWER・CANNED_CANDIDATE）を返す（api の試験で、取り次ぎだけを確かめる時）。
import { deflateSync } from "node:zlib";
import type { Server, ServerWebSocket } from "bun";
import { PEER_PAGE } from "./peer-page";

export type FakeCameraEntity = {
  /** `camera.living_room` など */
  entityId: string;
  /** HA での名前（friendly_name） */
  name: string;
  /** HA での状態。省けば idle */
  state?: string;
  /** WebRTC で映せるか。省けば true（false は、HLS だけのカメラ） */
  webrtc?: boolean;
  /**
   * 首振り（ONVIF の PTZ）。ある物は ONVIF の連携のカメラになる（エンティティの登録簿の platform が onvif。
   * 設定の診断に、プロファイルの PTZ が出る）。"relative" は RelativeMove も ContinuousMove も AbsoluteMove もできる
   * （多くのカメラ。元の向きへ戻せる）、"continuous" は ContinuousMove だけ。省けば、首振りできない（ONVIF でもない）
   */
  ptz?: "relative" | "continuous";
};

/** HA の照明かスイッチ（light.*・switch.* のエンティティ）。 */
export type FakeSwitchEntity = {
  /** `light.living_room`・`switch.fan` など（ドメインで、照明かスイッチかが決まる） */
  entityId: string;
  /** HA での名前（friendly_name） */
  name: string;
  /** HA での状態（on・off・unavailable など）。省けば off */
  state?: string;
};

/**
 * 予報の 1 つ（本物の HA の `weather.get_forecasts` の答えの 1 つと同じ形。単位は ℃・mm・km/h）。
 * 連携が出さない物（Met.no の precipitation_probability など）は、省く。
 */
export type FakeForecast = {
  /** その予報の時（ISO。本物の HA は UTC で言う） */
  datetime: string;
  condition?: string;
  /** 気温（日ごとの予報では、いちばん高い気温） */
  temperature?: number;
  /** いちばん低い気温（日ごとの予報だけ） */
  templow?: number;
  precipitation?: number;
  precipitation_probability?: number;
  wind_speed?: number;
  humidity?: number;
  /** 昼と夜の予報（twice_daily）だけ */
  is_daytime?: boolean;
};

/** HA の天気（weather.* のエンティティ）。 */
export type FakeWeatherEntity = {
  /** `weather.home` など */
  entityId: string;
  /** HA での名前（friendly_name） */
  name: string;
  /** いまの天気の言葉（エンティティの状態。sunny・rainy・unavailable など）。省けば sunny */
  condition?: string;
  /** いまの気温（℃）。省けば 15 */
  temperature?: number;
  /** 日ごとの予報。省けば、きょうから 5 日の決まった予報。null は、出せない天気 */
  daily?: FakeForecast[] | null;
  /** 時間ごとの予報。省けば、いまの時から 48 時間の決まった予報。null は、出せない天気 */
  hourly?: FakeForecast[] | null;
  /** 昼と夜の予報（twice_daily）。省けば、出せない天気 */
  twiceDaily?: FakeForecast[];
};

/** 日の出・日の入り（sun.sun のエンティティ）。 */
export type FakeSun = {
  /** 省けば above_horizon */
  state?: "above_horizon" | "below_horizon";
  /** 次の日の出・日の入り（ISO） */
  nextRising: string;
  nextSetting: string;
};

/** フィードの記事の 1 つ（feedreader が知らせる、feedparser の記事の、comu が読む所）。 */
export type FakeFeedEntry = {
  title: string;
  /** 記事の説明（HTML のこともある） */
  summary?: string;
  /** 書いた所（feedparser の source.title） */
  source?: string;
  /** 記事の時（ISO。本物は RFC 822 の字。どちらも Date.parse で読める） */
  published?: string;
  link?: string;
};

/**
 * HA のニュースのフィード（feedreader の連携。event.* のエンティティと、configuration_url にフィードの URL を持つ機器）。
 * エンティティの状態は、いちばん新しい記事が来た時（記事が無ければ unknown）。
 */
export type FakeFeed = {
  /** `event.top_news` など */
  entityId: string;
  /** HA での名前（friendly_name。本物は、フィードの題） */
  name: string;
  /** フィードの URL（機器の configuration_url。知らせの feed_url） */
  url: string;
  /** 初めからある記事（新しい順）。エンティティは、先頭の記事を言う。省けば、無い */
  entries?: FakeFeedEntry[];
  /** unavailable にすると、使えないフィード */
  state?: string;
};

/** HA の機器（デバイスの登録簿の 1 つ）。 */
export type FakeDevice = {
  id: string;
  /** HA での機器の名前（name） */
  name: string;
  /** 利用者が HA で付けた名前（name_by_user）。省けば null */
  nameByUser?: string;
  manufacturer?: string;
  model?: string;
  /** "service" は、サービス（天気・日の出など）。省けば null */
  entryType?: "service";
  /** 止めてある機器（disabled_by: "user"）。省けば false。この機器のエンティティも、止めてある物になる（disabled_by: "device"） */
  disabled?: boolean;
  /** この機器のエンティティ。カメラ・照明とスイッチ・いつもあるエンティティ（sensor.fake_temperature）・状態の無い物（登録簿にだけある）のどれでもよい */
  entityIds: string[];
  /** この機器の、止めてあるエンティティ（disabled_by: "user"。entityIds とは別に書く）。省けば無し */
  disabledEntityIds?: string[];
};

/** WebRTC の ICE の候補（ブラウザの `RTCIceCandidateInit` と同じ形）。 */
export type FakeIceCandidate = {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
};

/** 呼ばれたサービス（call_service の 1 つ）。 */
export type FakeServiceCall = {
  domain: string;
  service: string;
  /** service_data（無ければ空） */
  serviceData: Record<string, unknown>;
  /** target（`{ entity_id }` など。無ければ null） */
  target: Record<string, unknown> | null;
};

export type FakeWebRtcSession = {
  sessionId: string;
  entityId: string;
  /** 相手（api）が送ってきた offer の SDP */
  offer: string;
  /** HA の側で閉じた（相手が購読をやめた・相手とのつながりが切れた） */
  closed: boolean;
  /** 相手（api）から届いた候補 */
  candidates: FakeIceCandidate[];
};

export type FakeHomeAssistantOptions = {
  /** 0（省いた時）は、空いている所 */
  port?: number;
  /** 省けば 127.0.0.1 */
  hostname?: string;
  /** 受け付ける、長く使えるアクセストークン */
  token: string;
  /** auth_ok で名乗る HA の版。省けば FAKE_HA_VERSION */
  haVersion?: string;
  cameras?: FakeCameraEntity[];
  /** 照明とスイッチ（light.*・switch.*）。省けば DEFAULT_SWITCHES（light.fake_lamp だけ）。空なら、無い */
  switches?: FakeSwitchEntity[];
  /** 天気（weather.*）。省けば、無い */
  weathers?: FakeWeatherEntity[];
  /** 日の出・日の入り（sun.sun）。省けば、無い */
  sun?: FakeSun;
  /** HA の時計（get_config の time_zone）。省けば Asia/Tokyo */
  timeZone?: string;
  /** ニュースのフィード（feedreader）。省けば、無い */
  feeds?: FakeFeed[];
  /** true なら、feedreader の知らせの購読（subscribe_events）を unauthorized で断る（管理者でないトークンの代わり） */
  denyFeedreaderEvents?: boolean;
  /** 省けば、機器は無い（エンティティの登録簿には、カメラといつもあるエンティティだけが、機器無しで入る） */
  devices?: FakeDevice[];
  /** true なら、登録簿を読む命令（config/device_registry/list・config/entity_registry/list）を unauthorized で断る */
  denyRegistry?: boolean;
  /**
   * true なら、設定の診断（REST）を 403 で断る（管理者でないトークンの代わり。本物の HA は、管理者でなければ 401 を返す。
   * どちらでも comu は同じに扱う）
   */
  denyDiagnostics?: boolean;
};

export type FakeHomeAssistant = {
  /** HA の URL（`http://127.0.0.1:<port>`）。comu の api には、これを渡す */
  url: string;
  port: number;
  /** 映す側のページの URL（`<url>/peer`） */
  peerUrl: string;
  /** カメラを入れ替える。購読している相手には、違いだけを送る（足した・変わった・消えた） */
  setCameras: (cameras: FakeCameraEntity[]) => void;
  /**
   * 照明とスイッチを入れ替える（状態も、渡した物にする。省いた物は off）。購読している相手には、違いだけを送る
   * （登録簿の知らせも送る）
   */
  setSwitches: (switches: FakeSwitchEntity[]) => void;
  /** いまの照明とスイッチ（状態つきの写し。入れた順） */
  switches: () => Required<FakeSwitchEntity>[];
  /**
   * 機器を入れ替える。登録簿の知らせ（device_registry_updated・entity_registry_updated）を購読している相手には、
   * 本物の HA のように、変わった 1 つごとに知らせる（足した・変わった・消えた）
   */
  setDevices: (devices: FakeDevice[]) => void;
  /** 天気を入れ替える。購読している相手には、違いだけを送る（足した・変わった・消えた） */
  setWeathers: (weathers: FakeWeatherEntity[]) => void;
  /** 日の出・日の入りを入れ替える（null は、無くす） */
  setSun: (sun: FakeSun | null) => void;
  /** フィードを入れ替える（エンティティと、登録簿の機器）。購読している相手には、違いだけを送る */
  setFeeds: (feeds: FakeFeed[]) => void;
  /**
   * フィードに、新しい記事が届いたことにする（`entries` は新しい順）。本物の feedreader と同じく、記事ごとに
   * 知らせ（feedreader。中身に feed_url）を送り、エンティティを、いちばん新しい記事にする。
   */
  publishFeed: (entityId: string, entries: FakeFeedEntry[]) => void;
  /** カメラ・照明とスイッチ・天気・フィードの状態を変える（unavailable・streaming・on・rainy など） */
  setState: (entityId: string, state: string) => void;
  /** カメラのアクセストークンを新しくする（本物の HA は、5 分ごとにする。属性だけが変わる） */
  rotateAccessTokens: () => void;
  /**
   * カメラの 1 枚（`GET /api/camera_proxy/<entity_id>` が返す絵）を決める。JPEG か PNG の中身を渡す
   * （作り物の絵は `fakeCameraPicture`）。null は、絵を出せないことにする（本物の HA のように 500 で断る）。
   * 決めていないカメラは、灰色の絵を返す。
   */
  setCameraSnapshot: (entityId: string, image: Uint8Array | null) => void;
  /** 決めた 1 枚を、全部忘れる（どのカメラも、灰色の絵に戻る）。頼まれた記録も、空にする */
  clearCameraSnapshots: () => void;
  /** これまでに、1 枚を頼まれたカメラ（エンティティ。断った物も。頼まれた順の写し） */
  snapshotRequests: () => string[];
  /** これまでに呼ばれたサービス（断った物も。呼ばれた順の写し） */
  serviceCalls: () => FakeServiceCall[];
  /** 呼ばれたサービスの記録を、空にする */
  clearServiceCalls: () => void;
  /**
   * true の間は、サービス（onvif.ptz・weather.get_forecasts・照明とスイッチの turn_on など）を呼ばれると、
   * 本物の HA が失敗した時のように home_assistant_error で断る（照明とスイッチの状態は、変えない）
   */
  failServices: (on: boolean) => void;
  /** これまでの WebRTC のつなぎ（閉じた物も） */
  sessions: () => FakeWebRtcSession[];
  /** HA の側で、カメラが止まったことにする（相手へ `{type:"error"}` を送り、映す側のページのつなぎを閉じる）。 */
  failSession: (sessionId: string, message?: string) => void;
  /** 開いている WebRTC のつなぎの数 */
  readonly openSessions: number;
  /** 認証を通った相手（api）の WebSocket の数 */
  readonly connections: number;
  /** つないでいる、映す側のページの数 */
  readonly peers: number;
  /** 相手（api）の WebSocket を、全部切る（つなぎ直しを試す時）。HA の側は、すぐ相手を忘れる（この後の知らせは届かない） */
  dropConnections: () => void;
  stop: () => Promise<void>;
};

export const FAKE_HA_VERSION = "2026.11.0";

/** 首振りできるカメラの、ただ 1 つのプロファイルの token（unique_id の `#` の後ろ）。 */
export const FAKE_PROFILE_TOKEN = "profile_1";

/** 映す側のページが無い時に返す answer（中身は飾り。ブラウザには渡せない）。 */
export const CANNED_ANSWER = [
  "v=0",
  "o=- 0 0 IN IP4 127.0.0.1",
  "s=fake-home-assistant",
  "t=0 0",
  "m=video 9 UDP/TLS/RTP/SAVPF 96",
  "c=IN IP4 0.0.0.0",
  "a=mid:0",
  "a=sendonly",
  "a=rtpmap:96 H264/90000",
  "",
].join("\r\n");

/** 映す側のページが無い時に、answer の後に 1 つだけ送る候補。 */
export const CANNED_CANDIDATE: FakeIceCandidate = {
  candidate: "candidate:1 1 udp 2130706431 127.0.0.1 50000 typ host",
  sdpMid: "0",
  sdpMLineIndex: 0,
};

/** 省いた時の予報の、天気の言葉（日ごとに、順に）。 */
const DEFAULT_CONDITIONS = ["sunny", "partlycloudy", "rainy", "cloudy", "sunny"] as const;
const HOUR_MS = 3_600_000;

/**
 * 省いた時の予報（いまの時から数える）。日ごとは、きょうから 5 日（日本の昼の 12 時＝UTC の 3 時）、
 * 時間ごとは、いまの時から 48 時間。
 */
function defaultForecast(kind: "daily" | "hourly"): FakeForecast[] {
  const hour = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  if (kind === "hourly") {
    return Array.from({ length: 48 }, (_, index) => ({
      datetime: new Date(hour + index * HOUR_MS).toISOString(),
      condition: index % 8 === 5 ? "rainy" : "cloudy",
      temperature: 10 + (index % 6),
      precipitation: index % 8 === 5 ? 1.2 : 0,
      precipitation_probability: index % 8 === 5 ? 70 : 10,
      wind_speed: 7.2,
      humidity: 60,
    }));
  }
  // 日本の時計で「きょう」の、昼の 12 時
  const today =
    Math.floor((Date.now() + 9 * HOUR_MS) / (24 * HOUR_MS)) * 24 * HOUR_MS + 3 * HOUR_MS;
  return DEFAULT_CONDITIONS.map((condition, index) => ({
    datetime: new Date(today + index * 24 * HOUR_MS).toISOString(),
    condition,
    temperature: 16 - index,
    templow: 7 - index,
    precipitation: condition === "rainy" ? 4.2 : 0,
    precipitation_probability: condition === "rainy" ? 80 : 10,
    wind_speed: 10.8,
    humidity: 55,
  }));
}

/**
 * 照明とスイッチを省いた時の物（カメラ・天気などだけを選び出しているかを確かめるため。前は、いつもあった）。
 * 点いている照明が 1 つ。
 */
export const DEFAULT_SWITCHES: readonly FakeSwitchEntity[] = [
  { entityId: "light.fake_lamp", name: "照明（作り物）", state: "on" },
];

/** 照明とスイッチの、点ける・消す（どちらのドメインにもある）。 */
const SWITCH_SERVICES = ["turn_on", "turn_off", "toggle"] as const;

/**
 * 照明とスイッチのサービスで、service_data に書ける所（本物の HA の決まりの、鍵だけ。値は確かめない）。
 * target の代わりに書ける所は、どのサービスにもある。
 */
const TARGET_FIELDS = ["entity_id", "device_id", "area_id", "floor_id", "label_id"];
const LIGHT_TURN_ON_FIELDS = [
  "transition",
  "brightness",
  "brightness_pct",
  "brightness_step",
  "brightness_step_pct",
  "color_temp_kelvin",
  "rgb_color",
  "rgbw_color",
  "rgbww_color",
  "hs_color",
  "xy_color",
  "color_name",
  "white",
  "effect",
  "flash",
  "profile",
];
const LIGHT_TURN_OFF_FIELDS = ["transition", "flash"];

/** カメラのほかに、いつもあるエンティティ（カメラだけを選び出しているかを確かめるため）。 */
const OTHER_ENTITIES = {
  "sensor.fake_temperature": {
    s: "21.5",
    a: { friendly_name: "温度（作り物）", unit_of_measurement: "°C" },
  },
} as const;

type Subscription =
  | { kind: "entities" }
  | { kind: "webrtc"; sessionId: string }
  /** subscribe_events（eventType が null なら、全部の知らせ） */
  | { kind: "events"; eventType: string | null };
type ClientData = { kind: "client"; authed: boolean; subscriptions: Map<number, Subscription> };
type PeerData = { kind: "peer" };
type SocketData = ClientData | PeerData;
type Socket = ServerWebSocket<SocketData>;

type Session = FakeWebRtcSession & { socket: Socket; subscriptionId: number };

type CameraState = {
  entity: FakeCameraEntity & { state: string; webrtc: boolean };
  accessToken: string;
  lastChanged: number;
  lastUpdated: number;
};

/** カメラのほかの、変えられるエンティティ（天気・日の出）。 */
type OtherState = {
  state: string;
  attributes: Record<string, unknown>;
  lastChanged: number;
  lastUpdated: number;
};

/** 届いた命令（id と type のほかは、命令ごとに違う）。 */
type Command = { id: number; type: string; [key: string]: unknown };

/** 登録簿の 1 つ（本物の HA の、登録簿の list の 1 つと同じ形）。 */
type RegistryEntry = Record<string, unknown>;
type Registries = { devices: RegistryEntry[]; entities: RegistryEntry[] };

export async function startFakeHomeAssistant(
  options: FakeHomeAssistantOptions,
): Promise<FakeHomeAssistant> {
  const haVersion = options.haVersion ?? FAKE_HA_VERSION;
  const cameras = new Map<string, CameraState>();
  for (const camera of options.cameras ?? []) {
    cameras.set(camera.entityId, newCameraState(camera));
  }
  const others = new Map<string, OtherState>();
  const weathers = new Map<string, FakeWeatherEntity>();
  /** 照明とスイッチ（名前だけ。状態は others に持つ） */
  const switches = new Map<string, FakeSwitchEntity>();
  const feeds = new Map<string, FakeFeed>();
  let devices = [...(options.devices ?? [])];
  /** エンティティの登録簿の id（エンティティごとに 1 つ。変わらない） */
  const entityRegistryIds = new Map<string, string>();
  const clients = new Set<Socket>();
  const peers: Socket[] = [];
  const sessions: Session[] = [];
  const serviceCalls: FakeServiceCall[] = [];
  /** カメラの 1 枚（決めた物だけ。null は、出せない） */
  const snapshots = new Map<string, Uint8Array<ArrayBuffer> | null>();
  const snapshotRequests: string[] = [];
  let failingServices = false;
  const startedAt = Date.now() / 1000;
  setSwitches(options.switches ?? DEFAULT_SWITCHES);
  setWeathers(options.weathers ?? []);
  setSun(options.sun ?? null);
  setFeeds(options.feeds ?? []);

  const server: Server<SocketData> = Bun.serve({
    port: options.port ?? 0,
    hostname: options.hostname ?? "127.0.0.1",
    fetch(request, server) {
      const path = new URL(request.url).pathname;
      if (path === "/api/websocket") {
        const data: ClientData = { kind: "client", authed: false, subscriptions: new Map() };
        return server.upgrade(request, { data })
          ? undefined
          : new Response("WebSocket だけ", { status: 400 });
      }
      if (path === "/peer/ws") {
        return server.upgrade(request, { data: { kind: "peer" } })
          ? undefined
          : new Response("WebSocket だけ", { status: 400 });
      }
      if (path === "/peer") {
        return new Response(PEER_PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
      }
      const snapshot = path.match(/^\/api\/camera_proxy\/([^/]+)$/);
      if (snapshot?.[1] !== undefined) {
        return snapshotResponse(request, decodeURIComponent(snapshot[1]));
      }
      const diagnostics = path.match(/^\/api\/diagnostics\/config_entry\/([^/]+)$/);
      if (diagnostics?.[1] !== undefined) {
        return diagnosticsResponse(request, decodeURIComponent(diagnostics[1]));
      }
      return new Response("Not Found", { status: 404 });
    },
    websocket: {
      data: {} as SocketData,
      open(ws) {
        if (ws.data.kind === "peer") {
          peers.push(ws);
          return;
        }
        clients.add(ws);
        send(ws, { type: "auth_required", ha_version: haVersion });
      },
      message(ws, raw) {
        let message: unknown;
        try {
          message = JSON.parse(typeof raw === "string" ? raw : raw.toString());
        } catch {
          return;
        }
        if (typeof message !== "object" || message === null) return;
        if (ws.data.kind === "peer") {
          fromPeer(message as Record<string, unknown>);
        } else {
          fromClient(ws, ws.data, message as Record<string, unknown>);
        }
      },
      close(ws) {
        if (ws.data.kind === "peer") {
          const index = peers.indexOf(ws);
          if (index !== -1) peers.splice(index, 1);
          return;
        }
        forget(ws, ws.data);
      },
    },
  });

  // --- 相手（api）から ---

  function fromClient(ws: Socket, data: ClientData, message: Record<string, unknown>): void {
    if (!data.authed) {
      if (message.type === "auth" && message.access_token === options.token) {
        data.authed = true;
        send(ws, { type: "auth_ok", ha_version: haVersion });
      } else {
        send(ws, { type: "auth_invalid", message: "Invalid access token or password" });
        ws.close();
      }
      return;
    }
    if (typeof message.id !== "number" || typeof message.type !== "string") return;
    handleCommand(ws, data, message as Command);
  }

  /** 相手を忘れる（本物の HA も、つながりが切れると、その購読を全部やめる）。何度呼んでもよい。 */
  function forget(ws: Socket, data: ClientData): void {
    clients.delete(ws);
    for (const subscription of data.subscriptions.values()) {
      if (subscription.kind === "webrtc") closeSession(subscription.sessionId);
    }
    data.subscriptions.clear();
  }

  function handleCommand(ws: Socket, data: ClientData, command: Command) {
    const { id } = command;
    switch (command.type) {
      case "supported_features":
        return result(ws, id, null);
      case "ping":
        return send(ws, { id, type: "pong" });
      case "subscribe_entities": {
        data.subscriptions.set(id, { kind: "entities" });
        result(ws, id, null);
        const added: Record<string, unknown> = {};
        for (const [entityId, entity] of Object.entries(OTHER_ENTITIES)) {
          added[entityId] = { ...entity, c: ulid(), lc: startedAt, lu: startedAt };
        }
        for (const camera of cameras.values()) added[camera.entity.entityId] = compressed(camera);
        for (const [entityId, other] of others) added[entityId] = compressedOther(other);
        return send(ws, { id, type: "event", event: { a: added } });
      }
      // 本物の HA の get_config のうち、comu が読む所（時計の名前）と、形を保つための少し
      case "get_config":
        return result(ws, id, {
          latitude: 35.6895,
          longitude: 139.6917,
          elevation: 40,
          unit_system: {
            length: "km",
            mass: "g",
            temperature: "°C",
            volume: "L",
            wind_speed: "m/s",
            accumulated_precipitation: "mm",
          },
          location_name: "作り物の家",
          time_zone: options.timeZone ?? "Asia/Tokyo",
          components: ["camera", "onvif", "weather", "sun"],
          version: haVersion,
          state: "RUNNING",
          country: "JP",
          language: "ja",
        });
      case "subscribe_events": {
        const eventType = command.event_type;
        if (eventType !== undefined && typeof eventType !== "string") {
          return failure(
            ws,
            id,
            "invalid_format",
            "expected str for dictionary value @ data['event_type']",
          );
        }
        // 本物の HA は、管理者でないと、決まった知らせ（state_changed など）のほかは購読させない
        if (eventType === "feedreader" && options.denyFeedreaderEvents) {
          return failure(ws, id, "unauthorized", "Unauthorized");
        }
        data.subscriptions.set(id, { kind: "events", eventType: eventType ?? null });
        return result(ws, id, null);
      }
      case "config/device_registry/list":
        if (options.denyRegistry) return failure(ws, id, "unauthorized", "Unauthorized");
        return result(ws, id, registries().devices);
      case "config/entity_registry/list":
        if (options.denyRegistry) return failure(ws, id, "unauthorized", "Unauthorized");
        return result(ws, id, registries().entities);
      case "unsubscribe_events": {
        const subscriptionId = command.subscription;
        const subscription =
          typeof subscriptionId === "number" ? data.subscriptions.get(subscriptionId) : undefined;
        if (typeof subscriptionId !== "number" || subscription === undefined) {
          return failure(ws, id, "not_found", "Subscription not found.");
        }
        data.subscriptions.delete(subscriptionId);
        if (subscription.kind === "webrtc") closeSession(subscription.sessionId);
        return result(ws, id, null);
      }
      case "camera/capabilities": {
        const camera = cameraOf(command.entity_id);
        if (camera === undefined) return failure(ws, id, "not_found", "Camera not found");
        return result(ws, id, {
          frontend_stream_types: [camera.entity.webrtc ? "web_rtc" : "hls"],
          two_way_audio: false,
        });
      }
      case "camera/webrtc/get_client_config": {
        if (cameraOf(command.entity_id) === undefined) {
          return failure(ws, id, "not_found", "Camera not found");
        }
        return result(ws, id, { configuration: { iceServers: [] }, getCandidatesUpfront: false });
      }
      case "call_service":
        return callService(ws, command);
      case "camera/webrtc/offer":
        return offer(ws, data, command);
      case "camera/webrtc/candidate": {
        const session = sessions.find(
          (candidate) =>
            candidate.sessionId === command.session_id &&
            candidate.entityId === command.entity_id &&
            !candidate.closed,
        );
        const candidate = iceCandidateOf(command.candidate);
        if (session === undefined) return failure(ws, id, "not_found", "Unknown session");
        if (candidate === null) return failure(ws, id, "invalid_format", "Invalid candidate");
        session.candidates.push(candidate);
        toPeer({ type: "candidate", sessionId: session.sessionId, candidate });
        return result(ws, id, null);
      }
      default:
        return failure(ws, id, "unknown_command", "Unknown command.");
    }
  }

  function offer(ws: Socket, data: ClientData, command: Command) {
    const { id } = command;
    const camera = cameraOf(command.entity_id);
    if (camera === undefined || typeof command.offer !== "string") {
      return failure(ws, id, "not_found", "Camera not found");
    }
    if (!camera.entity.webrtc) {
      return failure(
        ws,
        id,
        "webrtc_offer_failed",
        "Camera does not support WebRTC, frontend_stream_types={'hls'}",
      );
    }
    const session: Session = {
      sessionId: ulid(),
      entityId: camera.entity.entityId,
      offer: command.offer,
      closed: false,
      candidates: [],
      socket: ws,
      subscriptionId: id,
    };
    sessions.push(session);
    data.subscriptions.set(id, { kind: "webrtc", sessionId: session.sessionId });
    // 本物の HA と同じ順: 結果 → session → answer → 候補
    result(ws, id, null);
    toSession(session, { type: "session", session_id: session.sessionId });
    if (!toPeer({ type: "offer", sessionId: session.sessionId, sdp: session.offer })) {
      toSession(session, { type: "answer", answer: CANNED_ANSWER });
      toSession(session, { type: "candidate", candidate: CANNED_CANDIDATE });
    }
  }

  /**
   * サービスを呼ぶ（本物の HA と同じ答え）。あるのは onvif.ptz と weather.get_forecasts と、照明とスイッチ
   * （light・switch の turn_on・turn_off・toggle）だけ。本物の HA と同じく、カメラが首振りできなくても
   * （ONVIF でない・PTZ が無い）、成功を返す（本物は、ログに書くだけ）。
   */
  function callService(ws: Socket, command: Command) {
    const { id } = command;
    const call: FakeServiceCall = {
      domain: String(command.domain ?? ""),
      service: String(command.service ?? ""),
      serviceData: structuredClone(recordOf(command.service_data) ?? {}),
      target: structuredClone(recordOf(command.target)),
    };
    serviceCalls.push(call);
    if (call.domain === "weather" && call.service === "get_forecasts") {
      return getForecasts(ws, command, call);
    }
    if (
      (call.domain === "light" || call.domain === "switch") &&
      (SWITCH_SERVICES as readonly string[]).includes(call.service)
    ) {
      return turnSwitches(ws, command, call);
    }
    if (call.domain !== "onvif" || call.service !== "ptz") {
      return send(ws, {
        id,
        type: "result",
        success: false,
        error: {
          code: "not_found",
          message: `Service ${call.domain}.${call.service} not found.`,
          translation_key: "service_not_found",
          translation_domain: "homeassistant",
          translation_placeholders: { domain: call.domain, service: call.service },
        },
      });
    }
    const invalid = invalidPtzData(call.serviceData);
    if (invalid !== null) return failure(ws, id, "invalid_format", invalid);
    // 本物の HA は、RelativeMove・AbsoluteMove に speed が無いと、カメラへ送る前に、HA の中でしくじる
    // （ONVIF の client が「Speed.PanTilt.x が要る」と断る。HA 2026.11 で確かめた）
    const mode = call.serviceData.move_mode ?? "RelativeMove";
    if (
      (mode === "RelativeMove" || mode === "AbsoluteMove") &&
      call.serviceData.speed === undefined
    ) {
      return failure(ws, id, "unknown_error", "Unknown error");
    }
    if (failingServices) {
      return failure(ws, id, "home_assistant_error", "Error trying to perform PTZ action (fake)");
    }
    // 本物の HA は、return_response が無ければ、context だけを返す
    return result(ws, id, { context: { id: ulid(), parent_id: null, user_id: null } });
  }

  /**
   * 天気の予報（weather.get_forecasts。HA 2026.11 で確かめた答え）: 答えを返すサービスなので、return_response が
   * 無ければ断る。予報は `response.<エンティティ>.forecast` に入る。
   */
  function getForecasts(ws: Socket, command: Command, call: FakeServiceCall) {
    const { id } = command;
    if (command.return_response !== true) {
      return failure(
        ws,
        id,
        "service_validation_error",
        "Validation error: An action which responds with data was called without return_response=True",
      );
    }
    const kind = call.serviceData.type;
    if (kind !== "daily" && kind !== "hourly" && kind !== "twice_daily") {
      return failure(
        ws,
        id,
        "invalid_format",
        "value must be one of ['daily', 'hourly', 'twice_daily'] for dictionary value @ data['type']",
      );
    }
    const target = call.target?.entity_id ?? call.serviceData.entity_id;
    const entityIds = (Array.isArray(target) ? target : [target]).filter(
      (entityId): entityId is string => typeof entityId === "string",
    );
    const found = entityIds.flatMap((entityId) => {
      const weather = weathers.get(entityId);
      return weather === undefined ? [] : [weather];
    });
    if (found.length === 0 || found.length !== entityIds.length) {
      return failure(
        ws,
        id,
        "home_assistant_error",
        `Action weather.get_forecasts did not match any entities: ${entityIds.join(", ")}`,
      );
    }
    if (failingServices) {
      return failure(ws, id, "home_assistant_error", "Error fetching the forecast (fake)");
    }
    const response: Record<string, unknown> = {};
    for (const weather of found) {
      const forecast = forecastsOf(weather)[kind];
      if (forecast === null) {
        return failure(
          ws,
          id,
          "home_assistant_error",
          `Weather entity '${weather.entityId}' doesn't support '${kind}' forecast`,
        );
      }
      response[weather.entityId] = { forecast: structuredClone(forecast) };
    }
    return result(ws, id, {
      context: { id: ulid(), parent_id: null, user_id: null },
      response,
    });
  }

  /**
   * 照明とスイッチを、点ける・消す・入れ替える（HA 2026.11 の light・switch と同じ振る舞い）:
   * - 本物の HA と同じく、ほかのドメインの物・無い物・使えない（unavailable）物は、黙って飛ばし、成功を返す
   * - 状態が変わった知らせ（エンティティの購読）を送ってから、結果を返す（本物も、この順で届く）
   */
  function turnSwitches(ws: Socket, command: Command, call: FakeServiceCall) {
    const { id } = command;
    const invalid = invalidSwitchData(call.domain, call.service, call.serviceData);
    if (invalid !== null) return failure(ws, id, "invalid_format", invalid);
    if (failingServices) {
      return failure(
        ws,
        id,
        "home_assistant_error",
        `Error calling ${call.domain}.${call.service} (fake)`,
      );
    }
    const target = call.target?.entity_id ?? call.serviceData.entity_id;
    const entityIds = (Array.isArray(target) ? target : [target]).filter(
      (entityId): entityId is string => typeof entityId === "string",
    );
    for (const entityId of entityIds) {
      if (!entityId.startsWith(`${call.domain}.`) || !switches.has(entityId)) continue;
      const current = others.get(entityId)?.state;
      if (current === undefined || current === "unavailable") continue;
      const on = call.service === "toggle" ? current !== "on" : call.service === "turn_on";
      putSwitch(entityId, on ? "on" : "off");
    }
    return result(ws, id, { context: { id: ulid(), parent_id: null, user_id: null } });
  }

  // --- カメラの 1 枚（REST） ---

  /**
   * 本物の HA の GET /api/camera_proxy/<entity_id> と同じ。長く使えるトークン（Authorization）か、
   * カメラのアクセストークン（`?token=`）で通る。無いカメラは 404、使えない（unavailable）カメラは 503、絵を出せない時は 500。
   */
  function snapshotResponse(request: Request, entityId: string): Response {
    if (request.method !== "GET") return new Response("405: Method Not Allowed", { status: 405 });
    const camera = cameras.get(entityId);
    const queryToken = new URL(request.url).searchParams.get("token");
    const allowed =
      request.headers.get("authorization") === `Bearer ${options.token}` ||
      (camera !== undefined && queryToken === camera.accessToken);
    if (!allowed) return new Response("401: Unauthorized", { status: 401 });
    snapshotRequests.push(entityId);
    if (camera === undefined) return new Response("404: Not Found", { status: 404 });
    if (camera.entity.state === "unavailable") {
      return new Response("503: Service Unavailable", { status: 503 });
    }
    const image = snapshots.has(entityId) ? snapshots.get(entityId) : DEFAULT_SNAPSHOT;
    if (image === null || image === undefined) {
      return new Response("500 Internal Server Error", { status: 500 });
    }
    return new Response(image, { headers: { "content-type": imageTypeOf(image) } });
  }

  // --- 設定の診断（REST） ---

  /** 首振りできるカメラの、設定（config entry）の id（エンティティごとに 1 つ。変わらない）。 */
  function configEntryIdOf(entityId: string): string {
    return `onvif-${entityId.replace(/[^a-zA-Z0-9_]/g, "_")}`;
  }

  /** 本物の HA の GET /api/diagnostics/config_entry/<id> と同じ形（ONVIF の連携の診断）。 */
  function diagnosticsResponse(request: Request, configEntryId: string): Response {
    if (request.method !== "GET") return new Response("405: Method Not Allowed", { status: 405 });
    if (request.headers.get("authorization") !== `Bearer ${options.token}`) {
      return new Response("401: Unauthorized", { status: 401 });
    }
    if (options.denyDiagnostics) return new Response("403: Forbidden", { status: 403 });
    const camera = [...cameras.values()].find(
      (candidate) =>
        candidate.entity.ptz !== undefined &&
        configEntryIdOf(candidate.entity.entityId) === configEntryId,
    );
    if (camera?.entity.ptz === undefined) return new Response(null, { status: 404 });
    const { entityId, name, ptz } = camera.entity;
    const mac = fakeMacOf(entityId);
    const payload = {
      home_assistant: { installation_type: "fake", version: haVersion, run_as_root: false },
      custom_components: {},
      integration_manifest: { domain: "onvif", name: "ONVIF", is_built_in: true },
      setup_times: {},
      data: {
        // 本物の HA は、host・username・password を隠す
        config: {
          entry_id: configEntryId,
          domain: "onvif",
          title: name,
          data: {
            name,
            host: "**REDACTED**",
            port: 2020,
            username: "**REDACTED**",
            password: "**REDACTED**",
          },
          options: {},
          unique_id: mac,
          disabled_by: null,
        },
        device: {
          info: {
            manufacturer: "Fake",
            model: "PTZ-1",
            fw_version: "1.0",
            serial_number: null,
            mac,
          },
          capabilities: { snapshot: true, events: false, ptz: true, imaging: false },
          profiles: [
            {
              index: 0,
              token: FAKE_PROFILE_TOKEN,
              name: "mainStream",
              video: { encoding: "H264", resolution: { width: 1920, height: 1080 } },
              ptz: {
                continuous: true,
                relative: ptz === "relative",
                absolute: ptz === "relative",
                presets: [],
              },
              video_source_token: "vs_1",
            },
          ],
          services: {},
          xaddrs: {},
        },
        events: { webhook_manager_state: 0, pullpoint_manager_state: 0 },
      },
      issues: [],
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "content-type": "application/json",
        "content-disposition": `attachment; filename="config_entry-onvif-${configEntryId}.json"`,
      },
    });
  }

  // --- 映す側のページから ---

  function fromPeer(message: Record<string, unknown>): void {
    const session = sessions.find((candidate) => candidate.sessionId === message.sessionId);
    if (session === undefined || session.closed) return;
    if (message.type === "answer" && typeof message.sdp === "string") {
      toSession(session, { type: "answer", answer: message.sdp });
    } else if (message.type === "candidate") {
      const candidate = iceCandidateOf(message.candidate);
      if (candidate !== null) toSession(session, { type: "candidate", candidate });
    }
  }

  /** いちばん後からつないだ、映す側のページへ送る。ページが無ければ false。 */
  function toPeer(message: object): boolean {
    const peer = peers.at(-1);
    if (peer === undefined) return false;
    send(peer, message);
    return true;
  }

  // --- WebRTC のつなぎ ---

  function toSession(session: Session, event: object): void {
    if (session.closed) return;
    send(session.socket, { id: session.subscriptionId, type: "event", event });
  }

  function closeSession(sessionId: string): void {
    const session = sessions.find((candidate) => candidate.sessionId === sessionId);
    if (session === undefined || session.closed) return;
    session.closed = true;
    toPeer({ type: "close", sessionId });
  }

  // --- エンティティ ---

  function cameraOf(entityId: unknown): CameraState | undefined {
    return typeof entityId === "string" ? cameras.get(entityId) : undefined;
  }

  function newCameraState(camera: FakeCameraEntity): CameraState {
    const now = Date.now() / 1000;
    return {
      entity: { state: "idle", webrtc: true, ...camera },
      accessToken: randomHex(32),
      lastChanged: now,
      lastUpdated: now,
    };
  }

  /** 本物の HA のカメラと同じ属性（アクセストークンも入っている。comu の api は、これを外へ出さない）。 */
  function attributesOf(camera: CameraState): Record<string, unknown> {
    return {
      access_token: camera.accessToken,
      entity_picture: `/api/camera_proxy/${camera.entity.entityId}?token=${camera.accessToken}`,
      friendly_name: camera.entity.name,
      supported_features: 2,
      frontend_stream_type: camera.entity.webrtc ? "web_rtc" : "hls",
    };
  }

  function compressed(camera: CameraState): Record<string, unknown> {
    return {
      s: camera.entity.state,
      a: attributesOf(camera),
      c: ulid(),
      lc: camera.lastChanged,
      lu: camera.lastUpdated,
    };
  }

  function compressedOther(other: OtherState): Record<string, unknown> {
    return {
      s: other.state,
      a: other.attributes,
      c: ulid(),
      lc: other.lastChanged,
      lu: other.lastUpdated,
    };
  }

  /** カメラのほかのエンティティを、足す・変える。購読している相手には、違いだけを送る。 */
  function putOther(entityId: string, state: string, attributes: Record<string, unknown>): void {
    const now = Date.now() / 1000;
    const current = others.get(entityId);
    if (current === undefined) {
      const other = { state, attributes, lastChanged: now, lastUpdated: now };
      others.set(entityId, other);
      publish({ a: { [entityId]: compressedOther(other) } });
      return;
    }
    const stateChanged = current.state !== state;
    const attributesChanged = JSON.stringify(current.attributes) !== JSON.stringify(attributes);
    if (!stateChanged && !attributesChanged) return;
    current.state = state;
    current.attributes = attributes;
    current.lastUpdated = now;
    if (stateChanged) current.lastChanged = now;
    const plus: Record<string, unknown> = { c: ulid() };
    if (stateChanged) {
      plus.s = state;
      plus.lc = now;
    } else {
      plus.lu = now;
    }
    if (attributesChanged) plus.a = attributes;
    publish({ c: { [entityId]: { "+": plus } } });
  }

  function removeOther(entityId: string): void {
    if (others.delete(entityId)) publish({ r: [entityId] });
  }

  /** 本物の HA の照明とスイッチと同じ属性（照明は、点ける・消すだけの物＝onoff）。 */
  function switchAttributesOf(entityId: string, state: string): Record<string, unknown> {
    const name = switches.get(entityId)?.name ?? entityId;
    if (!entityId.startsWith("light.")) return { friendly_name: name };
    return {
      supported_color_modes: ["onoff"],
      color_mode: state === "on" ? "onoff" : null,
      friendly_name: name,
      supported_features: 0,
    };
  }

  /** 照明かスイッチの状態を変える（属性も、状態に合わせる）。 */
  function putSwitch(entityId: string, state: string): void {
    putOther(entityId, state, switchAttributesOf(entityId, state));
  }

  function setSwitches(next: readonly FakeSwitchEntity[]): void {
    const before = registries();
    const nextIds = new Set(next.map((item) => item.entityId));
    for (const entityId of [...switches.keys()]) {
      if (nextIds.has(entityId)) continue;
      switches.delete(entityId);
      removeOther(entityId);
    }
    for (const item of next) {
      switches.set(item.entityId, { entityId: item.entityId, name: item.name });
      putSwitch(item.entityId, item.state ?? "off");
    }
    registriesChanged(before);
  }

  /** その天気が出す予報（省いた物は、決まった予報。null は、出せない）。 */
  function forecastsOf(weather: FakeWeatherEntity) {
    return {
      daily: weather.daily === undefined ? defaultForecast("daily") : weather.daily,
      hourly: weather.hourly === undefined ? defaultForecast("hourly") : weather.hourly,
      twice_daily: weather.twiceDaily ?? null,
    };
  }

  /** 本物の HA の天気と同じ属性（Met.no の物にならった）。 */
  function weatherAttributesOf(weather: FakeWeatherEntity): Record<string, unknown> {
    const forecasts = forecastsOf(weather);
    return {
      temperature: weather.temperature ?? 15,
      temperature_unit: "°C",
      humidity: 55,
      pressure: 1013,
      pressure_unit: "hPa",
      wind_bearing: 180,
      wind_speed: 10.8,
      wind_speed_unit: "km/h",
      visibility_unit: "km",
      precipitation_unit: "mm",
      attribution: "作り物の天気",
      friendly_name: weather.name,
      supported_features:
        (forecasts.daily === null ? 0 : 1) |
        (forecasts.hourly === null ? 0 : 2) |
        (forecasts.twice_daily === null ? 0 : 4),
    };
  }

  function setWeathers(next: FakeWeatherEntity[]): void {
    const before = registries();
    const nextIds = new Set(next.map((weather) => weather.entityId));
    for (const entityId of [...weathers.keys()]) {
      if (nextIds.has(entityId)) continue;
      weathers.delete(entityId);
      removeOther(entityId);
    }
    for (const weather of next) {
      weathers.set(weather.entityId, weather);
      putOther(weather.entityId, weather.condition ?? "sunny", weatherAttributesOf(weather));
    }
    registriesChanged(before);
  }

  function setSun(sun: FakeSun | null): void {
    if (sun === null) {
      removeOther("sun.sun");
      return;
    }
    putOther("sun.sun", sun.state ?? "above_horizon", {
      next_dawn: sun.nextRising,
      next_dusk: sun.nextSetting,
      next_midnight: sun.nextSetting,
      next_noon: sun.nextRising,
      next_rising: sun.nextRising,
      next_setting: sun.nextSetting,
      elevation: sun.state === "below_horizon" ? -20 : 30,
      azimuth: 180,
      rising: false,
      friendly_name: "Sun",
    });
  }

  /** フィードの機器の id（登録簿の機器。configuration_url にフィードの URL）。 */
  function feedDeviceIdOf(entityId: string): string {
    return `feed-${entityId.replace(/^event\./, "")}`;
  }

  /** 本物の feedreader の event.* のエンティティと同じ属性（いちばん新しい記事を言う）。 */
  function feedAttributesOf(
    feed: FakeFeed,
    latest: FakeFeedEntry | undefined,
  ): Record<string, unknown> {
    return {
      event_types: ["feedreader"],
      event_type: latest === undefined ? null : "feedreader",
      ...(latest === undefined
        ? {}
        : {
            title: latest.title,
            link: latest.link ?? null,
            description: latest.summary ?? null,
            content: null,
          }),
      friendly_name: feed.name,
    };
  }

  function setFeeds(next: FakeFeed[]): void {
    const before = registries();
    const nextIds = new Set(next.map((feed) => feed.entityId));
    for (const entityId of [...feeds.keys()]) {
      if (nextIds.has(entityId)) continue;
      feeds.delete(entityId);
      removeOther(entityId);
    }
    for (const feed of next) {
      feeds.set(feed.entityId, feed);
      const latest = feed.entries?.[0];
      putOther(
        feed.entityId,
        feed.state ?? (latest === undefined ? "unknown" : new Date(startedAt * 1000).toISOString()),
        feedAttributesOf(feed, latest),
      );
    }
    registriesChanged(before);
  }

  function publishFeed(entityId: string, entries: FakeFeedEntry[]): void {
    const feed = feeds.get(entityId);
    if (feed === undefined) throw new Error(`${entityId} は無い`);
    const latest = entries[0];
    if (latest === undefined) return;
    for (const entry of entries) {
      fire("feedreader", {
        title: entry.title,
        title_detail: { type: "text/plain", value: entry.title },
        link: entry.link ?? null,
        summary: entry.summary ?? "",
        published: entry.published ?? null,
        ...(entry.source === undefined ? {} : { source: { href: "", title: entry.source } }),
        feed_url: feed.url,
      });
    }
    // 状態は、記事が来た時（エンティティが、知らせを出した時）
    putOther(entityId, new Date().toISOString(), feedAttributesOf(feed, latest));
  }

  /** エンティティを購読している相手の全部へ、違いを送る。 */
  function publish(event: Record<string, unknown>): void {
    for (const ws of clients) {
      if (ws.data.kind !== "client") continue;
      for (const [id, subscription] of ws.data.subscriptions) {
        if (subscription.kind === "entities") send(ws, { id, type: "event", event });
      }
    }
  }

  function changed(camera: CameraState, stateChanged: boolean, attributesChanged: boolean) {
    const now = Date.now() / 1000;
    camera.lastUpdated = now;
    if (stateChanged) camera.lastChanged = now;
    const plus: Record<string, unknown> = { c: ulid() };
    if (stateChanged) {
      plus.s = camera.entity.state;
      plus.lc = now;
    } else {
      plus.lu = now;
    }
    if (attributesChanged) plus.a = attributesOf(camera);
    return { "+": plus };
  }

  function setCameras(next: FakeCameraEntity[]): void {
    const before = registries();
    const nextIds = new Set(next.map((camera) => camera.entityId));
    const removed = [...cameras.keys()].filter((entityId) => !nextIds.has(entityId));
    const added: Record<string, unknown> = {};
    const updated: Record<string, unknown> = {};
    for (const entityId of removed) cameras.delete(entityId);
    for (const entity of next) {
      const current = cameras.get(entity.entityId);
      if (current === undefined) {
        const camera = newCameraState(entity);
        cameras.set(entity.entityId, camera);
        added[entity.entityId] = compressed(camera);
        continue;
      }
      const before = current.entity;
      current.entity = { state: "idle", webrtc: true, ...entity };
      const stateChanged = before.state !== current.entity.state;
      const attributesChanged =
        before.name !== current.entity.name || before.webrtc !== current.entity.webrtc;
      if (stateChanged || attributesChanged) {
        updated[entity.entityId] = changed(current, stateChanged, attributesChanged);
      }
    }
    const event: Record<string, unknown> = {};
    if (Object.keys(added).length > 0) event.a = added;
    if (Object.keys(updated).length > 0) event.c = updated;
    if (removed.length > 0) event.r = removed;
    if (Object.keys(event).length > 0) publish(event);
    // 機器に入っていないカメラも、エンティティの登録簿にはある
    registriesChanged(before);
  }

  // --- 登録簿 ---

  /** いまの登録簿（本物の HA の config/device_registry/list・config/entity_registry/list と同じ形）。 */
  function registries(): Registries {
    const entities = new Map<string, RegistryEntry>();
    const addEntity = (entityId: string, deviceId: string | null, disabledBy: string | null) => {
      if (entities.has(entityId)) return;
      let registryId = entityRegistryIds.get(entityId);
      if (registryId === undefined) {
        registryId = randomHex(16);
        entityRegistryIds.set(entityId, registryId);
      }
      // 首振りできるカメラは、ONVIF の連携のカメラ（unique_id は `<MAC>#<プロファイルの token>`）
      const onvif = cameras.get(entityId)?.entity.ptz !== undefined;
      const feed = feeds.has(entityId);
      entities.set(entityId, {
        id: registryId,
        entity_id: entityId,
        unique_id: onvif ? `${fakeMacOf(entityId)}#${FAKE_PROFILE_TOKEN}` : entityId,
        platform: onvif ? "onvif" : feed ? "feedreader" : "fake",
        device_id: deviceId,
        area_id: null,
        config_entry_id: onvif ? configEntryIdOf(entityId) : null,
        disabled_by: disabledBy,
        hidden_by: null,
        entity_category: null,
        has_entity_name: false,
        name: null,
        original_name: null,
        icon: null,
        labels: [],
      });
    };
    for (const device of devices) {
      for (const entityId of device.entityIds) {
        addEntity(entityId, device.id, device.disabled ? "device" : null);
      }
      for (const entityId of device.disabledEntityIds ?? []) addEntity(entityId, device.id, "user");
    }
    for (const entityId of feeds.keys()) addEntity(entityId, feedDeviceIdOf(entityId), null);
    for (const entityId of [
      ...cameras.keys(),
      ...switches.keys(),
      ...Object.keys(OTHER_ENTITIES),
      ...weathers.keys(),
    ]) {
      addEntity(entityId, null, null);
    }
    // フィードの機器（本物の feedreader と同じく、サービスで、configuration_url にフィードの URL）
    const feedDevices: Array<FakeDevice & { url?: string }> = [...feeds.values()].map((feed) => ({
      id: feedDeviceIdOf(feed.entityId),
      name: feed.name,
      entryType: "service",
      url: feed.url,
      entityIds: [feed.entityId],
    }));
    const allDevices: Array<FakeDevice & { url?: string }> = [...devices, ...feedDevices];
    return {
      devices: allDevices.map((device) => ({
        id: device.id,
        name: device.name,
        name_by_user: device.nameByUser ?? null,
        manufacturer: device.manufacturer ?? null,
        model: device.model ?? null,
        model_id: null,
        sw_version: null,
        hw_version: null,
        serial_number: null,
        entry_type: device.entryType ?? null,
        disabled_by: device.disabled ? "user" : null,
        area_id: null,
        config_entries: [],
        config_entries_subentries: {},
        primary_config_entry: null,
        identifiers: [],
        connections: [],
        via_device_id: null,
        configuration_url: device.url ?? null,
        labels: [],
        created_at: startedAt,
        modified_at: startedAt,
      })),
      entities: [...entities.values()],
    };
  }

  /** 登録簿が `before` から変わった所を、変わった 1 つごとに知らせる（本物の HA と同じ）。 */
  function registriesChanged(before: Registries): void {
    const after = registries();
    for (const [eventType, key, entries, previous] of [
      ["device_registry_updated", "id", after.devices, before.devices],
      ["entity_registry_updated", "entity_id", after.entities, before.entities],
    ] as const) {
      const dataKey = eventType === "device_registry_updated" ? "device_id" : "entity_id";
      const old = new Map(previous.map((entry) => [entry[key], entry]));
      const next = new Map(entries.map((entry) => [entry[key], entry]));
      for (const [id, entry] of next) {
        const was = old.get(id);
        if (was === undefined) {
          fire(eventType, { action: "create", [dataKey]: id });
          continue;
        }
        // 本物の HA と同じく、changes には、変わった所の前の値を入れる
        const changes: Record<string, unknown> = {};
        for (const [field, value] of Object.entries(entry)) {
          if (JSON.stringify(value) !== JSON.stringify(was[field])) changes[field] = was[field];
        }
        if (Object.keys(changes).length > 0) {
          fire(eventType, { action: "update", [dataKey]: id, changes });
        }
      }
      for (const id of old.keys()) {
        if (!next.has(id)) fire(eventType, { action: "remove", [dataKey]: id });
      }
    }
  }

  /** subscribe_events で、その知らせを購読している相手の全部へ送る（本物の HA の知らせと同じ形）。 */
  function fire(eventType: string, data: Record<string, unknown>): void {
    const event = {
      event_type: eventType,
      data,
      origin: "LOCAL",
      time_fired: new Date().toISOString(),
      context: { id: ulid(), parent_id: null, user_id: null },
    };
    for (const ws of clients) {
      if (ws.data.kind !== "client") continue;
      for (const [id, subscription] of ws.data.subscriptions) {
        if (
          subscription.kind === "events" &&
          (subscription.eventType === null || subscription.eventType === eventType)
        ) {
          send(ws, { id, type: "event", event });
        }
      }
    }
  }

  function setDevices(next: FakeDevice[]): void {
    const before = registries();
    devices = [...next];
    registriesChanged(before);
  }

  function setState(entityId: string, state: string): void {
    const camera = cameras.get(entityId);
    const other = others.get(entityId);
    if (switches.has(entityId)) {
      putSwitch(entityId, state);
      return;
    }
    if (camera === undefined && other !== undefined) {
      putOther(entityId, state, other.attributes);
      return;
    }
    if (camera === undefined) throw new Error(`${entityId} は無い`);
    if (camera.entity.state === state) return;
    camera.entity.state = state;
    publish({ c: { [entityId]: changed(camera, true, false) } });
  }

  function rotateAccessTokens(): void {
    const updated: Record<string, unknown> = {};
    for (const camera of cameras.values()) {
      camera.accessToken = randomHex(32);
      updated[camera.entity.entityId] = changed(camera, false, true);
    }
    if (Object.keys(updated).length > 0) publish({ c: updated });
  }

  const port = server.port ?? 0;
  const url = `http://${options.hostname ?? "127.0.0.1"}:${port}`;
  return {
    url,
    port,
    peerUrl: `${url}/peer`,
    setCameras,
    setSwitches,
    switches: () =>
      [...switches.values()].map((item) => ({
        entityId: item.entityId,
        name: item.name,
        state: others.get(item.entityId)?.state ?? "off",
      })),
    setDevices,
    setWeathers,
    setSun,
    setFeeds,
    publishFeed,
    setState,
    rotateAccessTokens,
    setCameraSnapshot(entityId, image) {
      snapshots.set(entityId, image === null ? null : new Uint8Array(image));
    },
    clearCameraSnapshots() {
      snapshots.clear();
      snapshotRequests.length = 0;
    },
    snapshotRequests: () => [...snapshotRequests],
    serviceCalls: () => structuredClone(serviceCalls),
    clearServiceCalls() {
      serviceCalls.length = 0;
    },
    failServices(on) {
      failingServices = on;
    },
    sessions: () =>
      sessions.map(({ sessionId, entityId, offer, closed, candidates }) => ({
        sessionId,
        entityId,
        offer,
        closed,
        candidates: [...candidates],
      })),
    failSession(sessionId, message = "Camera stopped streaming") {
      const session = sessions.find((candidate) => candidate.sessionId === sessionId);
      if (session === undefined) throw new Error(`${sessionId} は無い`);
      toSession(session, { type: "error", code: "webrtc_offer_failed", message });
      toPeer({ type: "close", sessionId });
    },
    get openSessions() {
      return sessions.filter((session) => !session.closed).length;
    },
    get connections() {
      return [...clients].filter((ws) => ws.data.kind === "client" && ws.data.authed).length;
    },
    get peers() {
      return peers.length;
    },
    dropConnections() {
      for (const ws of [...clients]) {
        ws.close(1012, "dropped by the test");
        if (ws.data.kind === "client") forget(ws, ws.data);
      }
    },
    async stop() {
      await server.stop(true);
    },
  };
}

function send(ws: Socket, message: object): void {
  ws.send(JSON.stringify(message));
}

function result(ws: Socket, id: number, value: unknown): void {
  send(ws, { id, type: "result", success: true, result: value });
}

function failure(ws: Socket, id: number, code: string, message: string): void {
  send(ws, { id, type: "result", success: false, error: { code, message } });
}

/** オブジェクトなら、そのまま。違えば null。 */
function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** onvif.ptz の service_data を、本物の HA の決まりで確かめる。違えば、その訳（合っていれば null）。 */
function invalidPtzData(data: Record<string, unknown>): string | null {
  const choices: Record<string, readonly string[]> = {
    pan: ["LEFT", "RIGHT"],
    tilt: ["UP", "DOWN"],
    zoom: ["ZOOM_OUT", "ZOOM_IN"],
    move_mode: ["ContinuousMove", "RelativeMove", "AbsoluteMove", "GotoPreset", "Stop"],
  };
  // HA の small_float（0〜1 の数）
  const smallFloats = ["distance", "speed", "continuous_duration"];
  // preset と、エンティティのサービスに、いつも書ける所（target の代わりに service_data に書いてもよい）
  const others = ["preset", "entity_id", "device_id", "area_id", "floor_id", "label_id"];
  for (const [field, value] of Object.entries(data)) {
    const allowed = choices[field];
    if (allowed !== undefined) {
      if (typeof value !== "string" || !allowed.includes(value)) {
        return `value must be one of [${allowed.map((v) => `'${v}'`).join(", ")}] for dictionary value @ data['${field}']`;
      }
    } else if (smallFloats.includes(field)) {
      if (typeof value !== "number" || value < 0 || value > 1) {
        return `value must be at most 1 for dictionary value @ data['${field}']`;
      }
    } else if (!others.includes(field)) {
      return `extra keys not allowed @ data['${field}']`;
    }
  }
  return null;
}

/**
 * 照明とスイッチのサービスの service_data を、本物の HA の決まり（書ける鍵）で確かめる。違えば、その訳（合っていれば null）。
 * スイッチは、どのサービスも target のほかに何も取らない。
 */
function invalidSwitchData(
  domain: string,
  service: string,
  data: Record<string, unknown>,
): string | null {
  const allowed =
    domain !== "light"
      ? TARGET_FIELDS
      : service === "turn_off"
        ? [...TARGET_FIELDS, ...LIGHT_TURN_OFF_FIELDS]
        : [...TARGET_FIELDS, ...LIGHT_TURN_ON_FIELDS];
  const extra = Object.keys(data).find((field) => !allowed.includes(field));
  return extra === undefined ? null : `extra keys not allowed @ data['${extra}']`;
}

/** 色（赤・緑・青。0〜255）。 */
export type FakeColor = readonly [number, number, number];

export type FakeCameraPictureOptions = {
  /** 省けば 64 */
  width?: number;
  /** 省けば 36 */
  height?: number;
  /** 地の色 */
  color: FakeColor;
  /** 絵の中に置く四角（車の代わり）。場所と大きさは、絵の幅・高さに対する割合（0〜1） */
  box?: { x: number; y: number; width: number; height: number; color: FakeColor };
};

/**
 * 作り物のカメラの 1 枚（PNG）。1 色の地に、四角を 1 つ置ける。`setCameraSnapshot` に渡す。
 * 色の違う絵は、絵の特徴（comu の vision）も違うので、「車がある時」「ない時」を、色で作り分けられる。
 */
export function fakeCameraPicture(options: FakeCameraPictureOptions): Uint8Array<ArrayBuffer> {
  const width = options.width ?? 64;
  const height = options.height ?? 36;
  const { box } = options;
  const rows = new Uint8Array(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3);
    // 行の頭は、フィルタの種類（0＝そのまま）
    rows[row] = 0;
    for (let x = 0; x < width; x++) {
      const inBox =
        box !== undefined &&
        x >= box.x * width &&
        x < (box.x + box.width) * width &&
        y >= box.y * height &&
        y < (box.y + box.height) * height;
      rows.set(inBox ? box.color : options.color, row + 1 + x * 3);
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  // 8 ビット・RGB・圧縮 0・フィルタ 0・インターレース無し
  header.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(
    Buffer.concat([
      PNG_SIGNATURE,
      pngChunk("IHDR", header),
      pngChunk("IDAT", deflateSync(rows)),
      pngChunk("IEND", new Uint8Array(0)),
    ]),
  );
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const chunk = new Uint8Array(4 + body.length + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(body, 4);
  view.setUint32(4 + body.length, Bun.hash.crc32(body));
  return chunk;
}

/** 決めていないカメラが返す絵（灰色）。 */
const DEFAULT_SNAPSHOT = fakeCameraPicture({ color: [128, 128, 128] });

function imageTypeOf(image: Uint8Array): string {
  return image[0] === 0x89 && image[1] === 0x50 ? "image/png" : "image/jpeg";
}

/** カメラごとに決まった、作り物の MAC（エンティティから作る）。 */
function fakeMacOf(entityId: string): string {
  const hex = new Bun.CryptoHasher("sha1").update(entityId).digest("hex");
  return Array.from({ length: 6 }, (_, i) => hex.slice(i * 2, i * 2 + 2)).join(":");
}

function iceCandidateOf(value: unknown): FakeIceCandidate | null {
  if (typeof value !== "object" || value === null) return null;
  const { candidate, sdpMid, sdpMLineIndex, usernameFragment } = value as Record<string, unknown>;
  if (typeof candidate !== "string") return null;
  return {
    candidate,
    sdpMid: typeof sdpMid === "string" ? sdpMid : null,
    sdpMLineIndex: typeof sdpMLineIndex === "number" ? sdpMLineIndex : null,
    ...(typeof usernameFragment === "string" ? { usernameFragment } : {}),
  };
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** ULID に似た id（HA の session_id・context の id と同じ見た目）。 */
function ulid(): string {
  let time = Date.now();
  let head = "";
  for (let i = 0; i < 10; i++) {
    head = CROCKFORD.charAt(time % 32) + head;
    time = Math.floor(time / 32);
  }
  const random = crypto.getRandomValues(new Uint8Array(16));
  return head + Array.from(random, (byte) => CROCKFORD.charAt(byte % 32)).join("");
}

function randomHex(bytes: number): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("hex");
}
