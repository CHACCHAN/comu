// e2e のための、開発とは別の一式（api・試験用の IdP・Vite）の置き場所。
// `bun dev`（3000・3001・5173）とも、見た目の確認（design-preview・5199）とも重ならない。
// Playwright（Node）と、一式を起動するスクリプト（Bun）の両方から読むので、ここでは環境に寄った API を使わない。

export const WEB_PORT = 5273;
export const API_PORT = 3100;
export const IDP_PORT = 3101;
/** 試験の前の片付けを受ける口（e2e/stack/support.ts）。 */
export const SUPPORT_PORT = 3102;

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
export const MEDIA_BROWSER_ARGS = [
  "--use-fake-device-for-media-stream",
  "--use-fake-ui-for-media-stream",
  "--disable-features=WebRtcHideLocalIpsWithMdns",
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
