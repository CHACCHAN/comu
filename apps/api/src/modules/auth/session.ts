// ログインのセッション。ブラウザには乱数の Cookie だけを渡し、中身（利用者）は Redis に置く。
import { type UserPrincipal, userPrincipalSchema } from "@comu/shared";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { redis } from "../../platform/redis";

export const SESSION_COOKIE = "comu_session";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
/** Cookie の値の形: 32 バイトの乱数の base64url（43 文字）。 */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const cookieOptions = { path: "/", httpOnly: true, secure: true, sameSite: "Lax" } as const;

/** Redis の鍵。Cookie の値そのものは置かない（Redis を読めても、セッションを乗っ取れない）。 */
function sessionKey(token: string): string {
  return `auth:session:${new Bun.CryptoHasher("sha256").update(token).digest("hex")}`;
}

/** Cookie の値。形が違えば（無い・壊れている）null。 */
function sessionToken(c: Context): string | null {
  const token = getCookie(c, SESSION_COOKIE);
  return token !== undefined && TOKEN_PATTERN.test(token) ? token : null;
}

/** セッションを作り、Cookie を付ける。前のセッションが残っていれば消す。 */
export async function startSession(c: Context, principal: UserPrincipal): Promise<void> {
  const previous = sessionToken(c);
  if (previous) await redis.del(sessionKey(previous));

  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  await redis.set(sessionKey(token), JSON.stringify(principal), "EX", SESSION_TTL_SECONDS);
  setCookie(c, SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_TTL_SECONDS });
}

/** セッションを消し、Cookie も消す。ログインしていなくても失敗しない。 */
export async function endSession(c: Context): Promise<void> {
  const token = sessionToken(c);
  if (token) await redis.del(sessionKey(token));
  deleteCookie(c, SESSION_COOKIE, cookieOptions);
}

/**
 * セッションの Cookie から利用者を決める。セッションが生きていれば、Redis の期限を延ばす。
 * Cookie が無い・形が違う・セッションが無い（期限切れ・ログアウト済み）なら null。
 */
export async function resolveSessionPrincipal(c: Context): Promise<UserPrincipal | null> {
  const token = sessionToken(c);
  if (!token) return null;

  const key = sessionKey(token);
  const stored = await redis.getex(key, "EX", SESSION_TTL_SECONDS);
  if (stored === null) return null;

  const principal = parsePrincipal(stored);
  // 読めない中身（古い版が書いた形など）は、残さずに消す
  if (!principal) await redis.del(key);
  return principal;
}

function parsePrincipal(stored: string): UserPrincipal | null {
  try {
    const parsed = userPrincipalSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
