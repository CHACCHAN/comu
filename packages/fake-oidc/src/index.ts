// 試験と開発のための、作り物の OIDC の IdP（Authentik の代わり）。本番では使わない。
// Authorization Code + PKCE（S256）だけに応える。パスワードは無く、authorize の画面で利用者を選ぶだけ。
import { Hono } from "hono";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

export type FakeUser = {
  sub: string;
  name: string;
  email: string;
  groups: string[];
};

/** 鍵は authorize の `?user=` に渡す名前。 */
export const fakeUsers = {
  admin: {
    sub: "fake-admin",
    name: "管理者（試験用）",
    email: "admin@comu.test",
    groups: ["comu-admins"],
  },
  member: {
    sub: "fake-member",
    name: "家族（試験用）",
    email: "member@comu.test",
    groups: [],
  },
} satisfies Record<string, FakeUser>;

export type FakeOidcOptions = {
  /** issuer の URL（パスを含めてよい）。ID トークンの iss になり、各エンドポイントはこの下に並ぶ。 */
  issuer: string;
  /** ブラウザが開く authorize の URL。省けば `${issuer}/authorize`。issuer にブラウザから届かない時に使う。 */
  authorizationEndpoint?: string;
  clientId: string;
  clientSecret: string;
  /** 許す redirect_uri（完全一致）。 */
  redirectUris: string[];
  users?: Record<string, FakeUser>;
};

type PendingCode = {
  user: FakeUser;
  nonce: string | undefined;
  codeChallenge: string;
  redirectUri: string;
  expiresAt: number;
};

const CODE_TTL_MS = 60_000;
const ID_TOKEN_TTL_SECONDS = 300;
const KEY_ID = "fake-key-1";

export async function createFakeOidc(options: FakeOidcOptions): Promise<Hono> {
  const issuer = options.issuer.replace(/\/$/, "");
  const users: Record<string, FakeUser> = options.users ?? fakeUsers;
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(publicKey)), kid: KEY_ID, alg: "ES256", use: "sig" };
  const codes = new Map<string, PendingCode>();

  const app = new Hono().basePath(new URL(issuer).pathname.replace(/\/$/, ""));

  app.get("/.well-known/openid-configuration", (c) =>
    c.json({
      issuer,
      authorization_endpoint: options.authorizationEndpoint ?? `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      jwks_uri: `${issuer}/jwks`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["ES256"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["openid", "profile", "email"],
    }),
  );

  app.get("/jwks", (c) => c.json({ keys: [jwk] }));

  app.get("/authorize", (c) => {
    const q = c.req.query();
    if (q.client_id !== options.clientId) return c.text("unknown client_id", 400);
    if (!q.redirect_uri || !options.redirectUris.includes(q.redirect_uri)) {
      return c.text("redirect_uri is not allowed", 400);
    }
    if (q.response_type !== "code") return c.text("response_type must be code", 400);
    if (!q.code_challenge || q.code_challenge_method !== "S256") {
      return c.text("PKCE (S256) is required", 400);
    }

    const user = q.user === undefined ? undefined : users[q.user];
    if (!user) {
      // 利用者を選ぶ画面。選ぶと、同じ URL に ?user= を足して戻ってくる
      const links = Object.entries(users).map(([key, u]) => {
        const url = new URL(c.req.url);
        url.searchParams.set("user", key);
        const href = `${url.pathname}${url.search}`;
        return `<li><a href="${escapeHtml(href)}">${escapeHtml(u.name)}</a></li>`;
      });
      return c.html(
        `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>試験用のログイン</title><body style="font-family: sans-serif; max-width: 24rem; margin: 3rem auto; padding: 0 1rem; line-height: 2"><h1 style="font-size: 1.25rem">試験用のログイン</h1><p>誰としてログインしますか（開発と試験のための作り物の IdP です）。</p><ul>${links.join("")}</ul></body></html>`,
      );
    }

    const code = randomToken();
    codes.set(code, {
      user,
      nonce: q.nonce,
      codeChallenge: q.code_challenge,
      redirectUri: q.redirect_uri,
      expiresAt: Date.now() + CODE_TTL_MS,
    });
    const redirect = new URL(q.redirect_uri);
    redirect.searchParams.set("code", code);
    if (q.state !== undefined) redirect.searchParams.set("state", q.state);
    return c.redirect(redirect.href);
  });

  app.post("/token", async (c) => {
    const form = await c.req.parseBody();
    const client = clientCredentials(c.req.header("authorization"), form);
    if (client.id !== options.clientId || client.secret !== options.clientSecret) {
      return c.json({ error: "invalid_client" }, 401);
    }
    if (form.grant_type !== "authorization_code") {
      return c.json({ error: "unsupported_grant_type" }, 400);
    }

    const code = typeof form.code === "string" ? form.code : "";
    const pending = codes.get(code);
    codes.delete(code); // コードは 1 度しか使えない
    const verifier = typeof form.code_verifier === "string" ? form.code_verifier : "";
    if (
      !pending ||
      pending.expiresAt < Date.now() ||
      pending.redirectUri !== form.redirect_uri ||
      (await s256(verifier)) !== pending.codeChallenge
    ) {
      return c.json({ error: "invalid_grant" }, 400);
    }

    const { user } = pending;
    const idToken = await new SignJWT({
      name: user.name,
      preferred_username: user.sub,
      email: user.email,
      email_verified: true,
      groups: user.groups,
      ...(pending.nonce === undefined ? {} : { nonce: pending.nonce }),
    })
      .setProtectedHeader({ alg: "ES256", kid: KEY_ID })
      .setIssuer(issuer)
      .setSubject(user.sub)
      .setAudience(options.clientId)
      .setIssuedAt()
      .setExpirationTime(`${ID_TOKEN_TTL_SECONDS}s`)
      .sign(privateKey);

    return c.json({
      access_token: randomToken(),
      token_type: "Bearer",
      expires_in: ID_TOKEN_TTL_SECONDS,
      id_token: idToken,
    });
  });

  return app;
}

export type StartFakeOidcOptions = Omit<FakeOidcOptions, "issuer"> & {
  /** 待ち受けるポート。0（既定）なら空いているポート。 */
  port?: number;
  /** issuer のパス（例: "/dev-oidc"）。 */
  basePath?: string;
};

/** IdP を `http://localhost:<port><basePath>` で起動する。 */
export async function startFakeOidc({
  port = 0,
  basePath = "",
  ...options
}: StartFakeOidcOptions): Promise<{ issuer: string; stop: () => Promise<void> }> {
  let app: Hono | undefined;
  const server = Bun.serve({
    port,
    fetch: (request) => app?.fetch(request) ?? new Response("starting", { status: 503 }),
  });
  const issuer = `http://localhost:${server.port}${basePath}`;
  app = await createFakeOidc({ ...options, issuer });
  return { issuer, stop: () => server.stop(true) };
}

function clientCredentials(
  authorization: string | undefined,
  form: Record<string, unknown>,
): { id: unknown; secret: unknown } {
  if (authorization?.startsWith("Basic ")) {
    const [id = "", secret = ""] = atob(authorization.slice(6)).split(":");
    return { id: decodeURIComponent(id), secret: decodeURIComponent(secret) };
  }
  return { id: form.client_id, secret: form.client_secret };
}

async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return Buffer.from(digest).toString("base64url");
}

function randomToken(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch,
  );
}
