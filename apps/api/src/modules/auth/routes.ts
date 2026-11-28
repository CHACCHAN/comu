// OIDC ログイン（Authorization Code + PKCE）の入口。app.ts が `/api/auth` に載せる。
import type { UserPrincipal } from "@comu/shared";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { db } from "../../platform/db";
import { env } from "../../platform/env";
import { events } from "../../platform/events";
import { validate } from "../../platform/http";
import type { AppEnv } from "../../platform/principal";
import { redis } from "../../platform/redis";
import { beginLogin, completeLogin, type OidcIdentity } from "./oidc";
import { endSession, startSession } from "./session";

/** ログインを始めてからコールバックが来るまで待つ時間。 */
const LOGIN_TTL_SECONDS = 10 * 60;
const RETURN_TO_MAX_LENGTH = 2000;
/** ログインに失敗した時の戻り先。画面が `login=failed` を見て知らせる。 */
const LOGIN_FAILED = "/?login=failed";

/**
 * ログインを始めたブラウザに持たせる印。コールバックが同じブラウザから来たことを確かめる。
 * これが無いと、他人が自分のコールバックの URL を踏ませて、相手を自分の利用者でログインさせられる（ログイン CSRF）。
 */
const LOGIN_COOKIE = "comu_login";
const loginCookieOptions = {
  path: "/api/auth",
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
} as const;

/** ログインの途中の状態。Redis に state を鍵にして預ける。 */
const pendingLoginSchema = z.object({
  codeVerifier: z.string(),
  nonce: z.string(),
  returnTo: z.string(),
  /** ブラウザの印（comu_login）の SHA-256。印そのものは置かない。 */
  browserHash: z.string(),
});
type PendingLogin = z.infer<typeof pendingLoginSchema>;

function sha256Hex(value: string): string {
  return new Bun.CryptoHasher("sha256").update(value).digest("hex");
}

/** state は外から来る文字列なので、そのまま鍵にせずハッシュにする。 */
function pendingLoginKey(state: string): string {
  return `auth:login:${sha256Hex(state)}`;
}

/**
 * ログインの後の戻り先。comu の中のパスだけを通し、ほかは `/` にする（外のサイトへ飛ばす踏み台にしない）。
 * ブラウザと同じ読み方（URL）で確かめるので、タブや改行を挟んだ `//` も外として扱う。
 */
export function safeReturnTo(returnTo: string | undefined): string {
  if (returnTo === undefined || returnTo.length > RETURN_TO_MAX_LENGTH) return "/";
  if (!returnTo.startsWith("/") || returnTo.startsWith("//") || returnTo.startsWith("/\\")) {
    return "/";
  }
  let url: URL;
  try {
    url = new URL(returnTo, env.PUBLIC_ORIGIN);
  } catch {
    return "/";
  }
  if (url.origin !== env.PUBLIC_ORIGIN) return "/";
  // 読み直した結果が `//` で始まれば、ブラウザは外のサイトとして読む（例: `/.//evil.example`）
  if (url.pathname.startsWith("//")) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** state は 1 度しか使えない: 読むのと消すのを同時に行う。無い・期限切れ・壊れているなら null。 */
async function takePendingLogin(state: string): Promise<PendingLogin | null> {
  const stored = await redis.getdel(pendingLoginKey(state));
  if (stored === null) return null;
  try {
    const parsed = pendingLoginSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** ログインのたびに、IdP の今の値（名前・メール・管理者かどうか）で利用者を書き直す。 */
async function upsertUser(identity: OidcIdentity): Promise<UserPrincipal> {
  const fields = {
    name: identity.name,
    email: identity.email,
    isAdmin: identity.isAdmin,
    lastLoginAt: new Date(),
  };
  const user = await db.user.upsert({
    where: { oidcSubject: identity.subject },
    create: { oidcSubject: identity.subject, ...fields },
    update: fields,
  });
  // 人の一覧（通話の宛先）に出ている名前が、変わったかもしれない
  await events.emit("users.changed", {});
  return {
    kind: "user",
    userId: user.id,
    name: user.name,
    email: user.email,
    isAdmin: user.isAdmin,
  };
}

/** ログに残す失敗の理由。コールバックの URL（コードが入っている）や、エラーの中身は丸ごと出さない。 */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = "code" in error && typeof error.code === "string" ? ` [${error.code}]` : "";
  return `${error.name}${code}: ${error.message}`;
}

export const authRoutes = new Hono<AppEnv>()
  .get("/login", validate("query", z.object({ returnTo: z.string().optional() })), async (c) => {
    const returnTo = safeReturnTo(c.req.valid("query").returnTo);
    try {
      const { url, state, checks } = await beginLogin();
      const browserToken = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
        "base64url",
      );
      const pending: PendingLogin = { ...checks, returnTo, browserHash: sha256Hex(browserToken) };
      await redis.set(pendingLoginKey(state), JSON.stringify(pending), "EX", LOGIN_TTL_SECONDS);
      // 同じブラウザでログインを始め直すと上書きされ、前の state はコールバックで通らなくなる
      setCookie(c, LOGIN_COOKIE, browserToken, {
        ...loginCookieOptions,
        maxAge: LOGIN_TTL_SECONDS,
      });
      return c.redirect(url.href, 302);
    } catch (error) {
      // IdP に届かない時など。ブラウザの画面遷移なので、JSON ではなく画面へ戻す
      console.error(`auth: ログインを始められない（${describeError(error)}）`);
      return c.redirect(LOGIN_FAILED, 302);
    }
  })
  .get("/callback", async (c) => {
    // ブラウザの印は、通っても通らなくても、ここで捨てる
    const browserToken = getCookie(c, LOGIN_COOKIE);
    deleteCookie(c, LOGIN_COOKIE, loginCookieOptions);
    try {
      const state = c.req.query("state");
      const pending = state === undefined ? null : await takePendingLogin(state);
      if (state === undefined || pending === null) {
        console.warn("auth: コールバックの state が無いか、期限切れか、使用済み");
        return c.redirect(LOGIN_FAILED, 302);
      }
      if (browserToken === undefined || sha256Hex(browserToken) !== pending.browserHash) {
        console.warn("auth: コールバックが、ログインを始めたブラウザから来ていない");
        return c.redirect(LOGIN_FAILED, 302);
      }
      const identity = await completeLogin(new URL(c.req.url).search, state, pending);
      await startSession(c, await upsertUser(identity));
      return c.redirect(pending.returnTo, 302);
    } catch (error) {
      console.error(`auth: ログインを終えられない（${describeError(error)}）`);
      return c.redirect(LOGIN_FAILED, 302);
    }
  })
  .post("/logout", async (c) => {
    await endSession(c);
    return c.body(null, 204);
  });
