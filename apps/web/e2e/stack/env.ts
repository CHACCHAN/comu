// e2e のための、開発とは別の一式（api・試験用の IdP・Vite）の置き場所。
// `bun dev`（3000・3001・5173）とも、見た目の確認（design-preview・5199）とも重ならない。
// Playwright（Node）と、一式を起動するスクリプト（Bun）の両方から読むので、ここでは環境に寄った API を使わない。

export const WEB_PORT = 5273;
export const API_PORT = 3100;
export const IDP_PORT = 3101;
/** 試験の前の片付けを受ける口（e2e/stack/support.ts）。 */
export const SUPPORT_PORT = 3102;

/**
 * 作り物の Home Assistant（e2e/stack/support.ts が起こす。@comu/fake-home-assistant）。e2e の api は、ここへつなぐ。
 * 映像は、試験のブラウザで開く「作り物のカメラ」のページ（`/peer`）が、WebRTC で送る。
 * `hlsOnly` は、WebRTC で映せないカメラ（HA が断る）。`living` は、首振りできて、元の向きへも戻せる。`hlsOnly` も首振りできるが、
 * 押している間だけ動く物（ContinuousMove だけ）で、元の向きへは戻せない（どちらも、e2e/stack/support.ts で、ONVIF の PTZ を付ける）。
 * `switches` は、照明とスイッチ（部屋に置けて、点ける・消すことができる。初めは、どちらも消えている。
 * 片付けのたびに、消えている形に戻る）。
 * `devices` は、HA の機器（デバイスの登録簿）。カメラも照明もスイッチも無い機器（`otherDevices`）は、管理の一覧に、
 * 置けない物として出る。サービス（天気予報）と、止めてある機器は、出ない。
 */
export const FAKE_HOME_ASSISTANT = {
  port: 3103,
  token: "comu-e2e-home-assistant-token",
  cameras: {
    living: { entityId: "camera.living_room", name: "リビングのカメラ" },
    entrance: { entityId: "camera.entrance", name: "玄関のカメラ" },
    hlsOnly: { entityId: "camera.old_camera", name: "古いカメラ" },
  },
  /** 照明とスイッチ（HA の light.*・switch.*。それぞれ、同じ名前の機器にある） */
  switches: {
    light: { entityId: "light.living_room", name: "リビングの照明" },
    fan: { entityId: "switch.fan", name: "扇風機" },
  },
  /** カメラも照明もスイッチも無い機器（一覧には出るが、置けない） */
  otherDevices: {
    thermometer: { name: "温度計", detail: "Fake TH-1" },
    motion: { name: "玄関のセンサー", detail: "Fake MS-1" },
  },
  /** 一覧に出ない機器 */
  hiddenDevices: { service: "天気予報", disabled: "止めてある機器" },
  devices: [
    {
      id: "device-living-camera",
      name: "リビングのカメラ",
      manufacturer: "ONVIF",
      model: "IPC-100",
      entityIds: ["camera.living_room", "binary_sensor.living_room_motion"],
    },
    {
      id: "device-entrance-camera",
      name: "玄関のカメラ",
      manufacturer: "ONVIF",
      model: "IPC-200",
      entityIds: ["camera.entrance"],
    },
    {
      id: "device-lamp",
      name: "リビングの照明",
      manufacturer: "Fake",
      model: "電球 A1",
      entityIds: ["light.living_room"],
    },
    {
      id: "device-fan",
      name: "扇風機",
      manufacturer: "Fake",
      model: "FAN-1",
      entityIds: ["switch.fan"],
    },
    {
      id: "device-thermometer",
      name: "温度計",
      manufacturer: "Fake",
      model: "TH-1",
      entityIds: ["sensor.fake_temperature"],
    },
    {
      id: "device-motion",
      name: "玄関のセンサー",
      manufacturer: "Fake",
      model: "MS-1",
      entityIds: ["binary_sensor.entrance_motion"],
    },
    { id: "device-forecast", name: "天気予報", entryType: "service" as const, entityIds: [] },
    { id: "device-off", name: "止めてある機器", disabled: true, entityIds: [] },
  ],
  /** 天気（weather.*）。管理の「天気・ニュース」で選べる。予報は、作り物の HA の決まった物。`weather` は、使える 1 つ */
  weather: { entityId: "weather.chiba", name: "千葉" },
  weathers: [
    { entityId: "weather.chiba", name: "千葉" },
    { entityId: "weather.backyard", name: "庭の観測所", condition: "unavailable" },
  ],
  /**
   * ニュースのフィード（feedreader の event.*）。管理の「天気・ニュース」で選べる。初めは、記事が無い
   * （試験が `publishFeed` で届ける）。URL は、どこにも尋ねない作り物
   */
  feeds: [
    { entityId: "event.top_news", name: "主なニュース", url: "https://news.example.test/top.xml" },
    {
      entityId: "event.sports_news",
      name: "スポーツ",
      url: "https://news.example.test/sports.xml",
    },
    { entityId: "event.world_news", name: "国際", url: "https://news.example.test/world.xml" },
  ],
  /** 作り物のカメラのページが描く大きさ */
  width: 320,
  height: 180,
};
/**
 * 作り物の LLM の口（e2e/stack/support.ts が起こす。@comu/fake-llm。LiteLLM の代わり）。e2e の api は、ここへ頼む。
 * 頼まれるたびに、決まった絵（SVG）を順に返す。鍵が違う頼みは、断る。
 */
export const FAKE_LLM = {
  port: 3104,
  apiKey: "comu-e2e-llm-key",
  model: "comu-e2e-model",
  effort: "low",
};
export const FAKE_LLM_URL = `http://127.0.0.1:${FAKE_LLM.port}`;
export const FAKE_HOME_ASSISTANT_URL = `http://127.0.0.1:${FAKE_HOME_ASSISTANT.port}`;
/** ブラウザが開く入口。api と IdP も、Vite のプロキシ越しにここから届く。 */
export const ORIGIN = `http://localhost:${WEB_PORT}`;
export const SUPPORT_URL = `http://127.0.0.1:${SUPPORT_PORT}`;

const IDP_BASE_PATH = "/dev-oidc";
const E2E_DATABASE = "comu_e2e";
const E2E_REDIS_INDEX = 15;
/**
 * 試験のブラウザが、映像・音声でつなぐ LiveKit。開発コンテナの中では、サービス名で届く。
 * ほかの所（CI は localhost）で回す時は、`COMU_E2E_LIVEKIT_URL` で変える。
 */
export const E2E_LIVEKIT_URL = process.env.COMU_E2E_LIVEKIT_URL ?? "ws://livekit:7880";
/** 作り物の、地震の配信（e2e/stack/support.ts の中の WebSocket）。本物の P2P地震情報には、つながない。 */
export const QUAKE_WS_URL = `ws://127.0.0.1:${SUPPORT_PORT}/quake`;
/** e2e の api が、呼び出しを続ける秒数（本番は `CALL_RING_SECONDS` の 45 秒）。 */
export const E2E_RING_SECONDS = 12;

/**
 * 通話の試験のための、Chromium の起動の引数。
 *   作り物のカメラとマイクを使い、許可を尋ねる画面を出さずに許す。
 *   WebRtcHideLocalIpsWithMdns を切らないと、コンテナの中では相手（LiveKit）への道が見つからない。
 */
const MEDIA_ARGS = [
  "--use-fake-device-for-media-stream",
  "--use-fake-ui-for-media-stream",
  "--disable-features=WebRtcHideLocalIpsWithMdns",
];

/**
 * 試験のブラウザの、ふだんの引数（通話の引数＋ WebGL を切る）。
 * 画面のガラス（Liquid Glass UI）は、WebGL2 で描く。コンテナの中には GPU が無く、Chromium は、ソフトウェア（SwiftShader）で
 * 描くので、1 回押すたびに数秒かかり、試験が時間切れになる。振る舞いの試験では、WebGL を切って、ガラスを、CSS だけの形
 * （WebGL2 の無い端末と同じ形）で出す。ガラスを描いた時の振る舞いは、`glass.spec.ts` が、`GLASS_BROWSER_ARGS` で確かめる。
 */
export const MEDIA_BROWSER_ARGS = [...MEDIA_ARGS, "--disable-webgl", "--disable-webgl2"];

/** ガラスを、WebGL2（ソフトウェア）で描かせる時の引数（`glass.spec.ts` だけ。重い）。 */
export const GLASS_BROWSER_ARGS = [
  ...MEDIA_ARGS,
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
  "--ignore-gpu-blocklist",
];

export const idp = {
  port: IDP_PORT,
  basePath: IDP_BASE_PATH,
  issuer: `http://localhost:${IDP_PORT}${IDP_BASE_PATH}`,
  authorizationEndpoint: `${ORIGIN}${IDP_BASE_PATH}/authorize`,
  redirectUri: `${ORIGIN}/api/auth/callback`,
  clientId: "comu-e2e",
  clientSecret: "comu-e2e-secret",
  adminGroup: "comu-admins",
};

/** 開発の接続先（環境変数）から、e2e 専用の DB（comu_e2e）と Redis（15 番）の接続先を作る。 */
export function stores(env: Record<string, string | undefined>) {
  const devDatabaseUrl = requireEnv(env, "DATABASE_URL");
  const databaseUrl = new URL(devDatabaseUrl);
  databaseUrl.pathname = `/${E2E_DATABASE}`;
  const redisUrl = new URL(requireEnv(env, "REDIS_URL"));
  redisUrl.pathname = `/${E2E_REDIS_INDEX}`;
  return {
    database: E2E_DATABASE,
    devDatabaseUrl,
    databaseUrl: databaseUrl.href,
    redisUrl: redisUrl.href,
  };
}

/** e2e の api に渡す環境変数。 */
export function apiEnv(env: Record<string, string | undefined>): Record<string, string> {
  const { databaseUrl, redisUrl } = stores(env);
  return {
    PORT: String(API_PORT),
    PUBLIC_ORIGIN: ORIGIN,
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    OIDC_ISSUER: idp.issuer,
    OIDC_CLIENT_ID: idp.clientId,
    OIDC_CLIENT_SECRET: idp.clientSecret,
    OIDC_ADMIN_GROUP: idp.adminGroup,
    HOME_ASSISTANT_URL: FAKE_HOME_ASSISTANT_URL,
    HOME_ASSISTANT_TOKEN: FAKE_HOME_ASSISTANT.token,
    LLM_BASE_URL: FAKE_LLM_URL,
    LLM_API_KEY: FAKE_LLM.apiKey,
    LLM_MODEL: FAKE_LLM.model,
    LLM_EFFORT: FAKE_LLM.effort,
    // 絵の特徴を取るモデル: 本物（DINO）ではなく、色の平均を出すだけの小さい ONNX（api の試験と同じ物。場所は、api の
    // ディレクトリから）。車が家にあるかは、1 秒ごとに確かめる（様子は、同じ答えが 2 回続くと変わる）
    VISION_MODEL_PATH: "src/modules/vision/testdata/tiny-cls.onnx",
    CAR_CHECK_SECONDS: "1",
    // 映像・音声: 試験のブラウザも開発コンテナの中で動くので、LiveKit にはサービス名で直接つなぐ
    // （開発の入口の URL は、コンテナの中からは届かない）。api からの接続先と鍵は、コンテナの環境変数のまま
    LIVEKIT_PUBLIC_URL: E2E_LIVEKIT_URL,
    // 「誰も出ない」を待てる長さにする。短すぎると、呼び出しの間の操作（出る・読み込み直す）が間に合わない
    CALL_RING_SECONDS: String(E2E_RING_SECONDS),
    // 地震の知らせ: 管理者が「受ける」にした時だけ、api がつなぎに来る。相手は、作り物の配信
    QUAKE_WS_URL,
  };
}

/** e2e の Vite に渡す環境変数（vite.config.ts が読む）。 */
export const webEnv: Record<string, string> = {
  COMU_WEB_PORT: String(WEB_PORT),
  COMU_WEB_HMR_CLIENT_PORT: String(WEB_PORT),
  COMU_WEB_API_TARGET: `http://localhost:${API_PORT}`,
  COMU_WEB_OIDC_TARGET: `http://localhost:${IDP_PORT}`,
};

function requireEnv(env: Record<string, string | undefined>, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} が無い（開発コンテナの中で動かす）`);
  return value;
}
