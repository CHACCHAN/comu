// OIDC の IdP（Authentik）とのやりとり。設定は、最初に使う時に IdP から読んで覚える。
import * as oidc from "openid-client";
import { env } from "../../platform/env";

/** IdP に登録するリダイレクト先。api はリバースプロキシの後ろにいるので、外から見た origin で作る。 */
export const redirectUri = `${env.PUBLIC_ORIGIN}/api/auth/callback`;

const SCOPE = "openid profile email";
/** IdP が応えない時に、ログインの画面を長く待たせない（秒）。 */
const IDP_TIMEOUT_SECONDS = 10;

/**
 * 最初に呼ばれた時に 1 度だけ読み、成功した結果を覚える。
 * 失敗は覚えない（次に呼ばれた時にもう 1 度読む）。同時に呼ばれた分は、同じ 1 回を待つ。
 */
export function lazyRetry<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    if (!pending) {
      const attempt = load().catch((error: unknown) => {
        if (pending === attempt) pending = null;
        throw error;
      });
      pending = attempt;
    }
    return pending;
  };
}

/** 平文の http を許してよい issuer か。自分の機械（開発と試験の IdP）だけ。 */
export function isLoopbackHttp(issuer: URL): boolean {
  return (
    issuer.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(issuer.hostname)
  );
}

/** IdP の設定。IdP が止まっていても api は起動でき、ログインの時に読みに行く。 */
const configuration = lazyRetry(() => {
  const issuer = new URL(env.OIDC_ISSUER);
  return oidc.discovery(issuer, env.OIDC_CLIENT_ID, env.OIDC_CLIENT_SECRET, undefined, {
    execute: isLoopbackHttp(issuer) ? [oidc.allowInsecureRequests] : [],
    timeout: IDP_TIMEOUT_SECONDS,
  });
});

/** ログインを始める時に作り、コールバックまで Redis に預ける値。 */
export type LoginChecks = {
  codeVerifier: string;
  nonce: string;
};

/** IdP の authorize の URL と、コールバックで照らし合わせる値を作る。 */
export async function beginLogin(): Promise<{ url: URL; state: string; checks: LoginChecks }> {
  const config = await configuration();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri,
    scope: SCOPE,
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  return { url, state, checks: { codeVerifier, nonce } };
}

/** ID トークンから取り出した利用者。 */
export type OidcIdentity = {
  subject: string;
  name: string;
  email: string | null;
  isAdmin: boolean;
};

/**
 * コールバックのクエリ（`?code=...&state=...`）からトークンをもらい、ID トークンを確かめる。
 * state・nonce・PKCE・署名のどれかが合わなければ、または IdP が `error=` を返していれば throw する。
 */
export async function completeLogin(
  callbackSearch: string,
  state: string,
  checks: LoginChecks,
): Promise<OidcIdentity> {
  const config = await configuration();
  // リクエストの URL はプロキシの内側のものなので、IdP に渡した redirect_uri から作り直す
  const currentUrl = new URL(`${redirectUri}${callbackSearch}`);
  const tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
    pkceCodeVerifier: checks.codeVerifier,
    expectedState: state,
    expectedNonce: checks.nonce,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (!claims) throw new Error("ID トークンが無い");
  return identityFromClaims(claims, env.OIDC_ADMIN_GROUP);
}

/** ID トークンの中身を、comu の利用者の形に直す。 */
export function identityFromClaims(
  claims: { sub: string } & Record<string, unknown>,
  adminGroup: string,
): OidcIdentity {
  const groups = Array.isArray(claims.groups) ? claims.groups : [];
  return {
    subject: claims.sub,
    name: text(claims.name) ?? text(claims.preferred_username) ?? claims.sub,
    email: text(claims.email) ?? null,
    isAdmin: groups.includes(adminGroup),
  };
}

/** 中身のある文字列だけを通す（Authentik は、名前を決めていない利用者の name を空で返す）。 */
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}
