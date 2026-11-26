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
