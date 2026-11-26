// ログインの流れを、作り物の IdP（@comu/fake-oidc）と本物の Redis・PostgreSQL で通しで確かめる。
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { fakeUsers } from "@comu/fake-oidc";
import { userPrincipalSchema } from "@comu/shared";
import { Hono } from "hono";
import { resetDb, resetRedis } from "../../../test/helpers";
import { db } from "../../platform/db";
import type { AppEnv } from "../../platform/principal";
import { redis } from "../../platform/redis";
import { authRoutes, resolveSessionPrincipal } from "./index";

const DAY = 24 * 60 * 60;
const publicOrigin = process.env.PUBLIC_ORIGIN ?? "";

// app.ts と同じ所（/api/auth）に載せる。/probe は、Cookie から決まった送り主をそのまま返す
const app = new Hono<AppEnv>()
  .route("/api/auth", authRoutes)
  .get("/probe", async (c) => c.json({ principal: await resolveSessionPrincipal(c) }));

beforeEach(async () => {
  await resetDb();
  await resetRedis();
  // 失敗の試験でログが流れないようにする
  spyOn(console, "error").mockImplementation(() => {});
  spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  mock.restore();
});

type FakeUserKey = keyof typeof fakeUsers;

/** 返事の Set-Cookie から、その名前の Cookie の 1 行を取り出す。 */
function setCookieOf(res: Response, name: string): string | undefined {
  return res.headers.getSetCookie().find((line) => line.startsWith(`${name}=`));
}

/** Set-Cookie の 1 行から、値だけを取り出す。 */
function cookieValue(setCookie: string): string {
  const pair = setCookie.split(";")[0] ?? "";
  return pair.slice(pair.indexOf("=") + 1);
}

/** Set-Cookie の 1 行から、値のほかの属性を小文字で並べて取り出す。 */
function cookieAttributes(setCookie: string): string[] {
  return setCookie
    .split(";")
    .slice(1)
    .map((part) => part.trim().toLowerCase())
    .sort();
}

/** ブラウザが送る Cookie ヘッダ。 */
function cookies(jar: { login?: string; session?: string }): Record<string, string> {
  const pairs = [
    jar.login === undefined ? null : `comu_login=${jar.login}`,
    jar.session === undefined ? null : `comu_session=${jar.session}`,
  ].filter((pair) => pair !== null);
  return pairs.length === 0 ? {} : { cookie: pairs.join("; ") };
}

/** `GET /login` を呼び、IdP の authorize の URL と、ブラウザに付いた印（comu_login）を得る。 */
async function startLogin(returnTo?: string) {
  const query = returnTo === undefined ? "" : `?returnTo=${encodeURIComponent(returnTo)}`;
  const res = await app.request(`/api/auth/login${query}`);
  expect(res.status).toBe(302);
  const setCookie = setCookieOf(res, "comu_login") ?? "";
  return {
    authorizeUrl: new URL(res.headers.get("location") ?? ""),
    loginSetCookie: setCookie,
    loginCookie: cookieValue(setCookie),
  };
}

/** IdP で利用者を選び、戻り先（コールバック）のパスとクエリを得る。 */
async function approveAtIdp(authorizeUrl: URL, user: FakeUserKey): Promise<string> {
  const url = new URL(authorizeUrl);
  url.searchParams.set("user", user);
  const res = await fetch(url, { redirect: "manual" });
  expect(res.status).toBe(302);
  const callback = new URL(res.headers.get("location") ?? "");
  expect(callback.origin).toBe(publicOrigin);
  return `${callback.pathname}${callback.search}`;
}

const sessionSetCookie = (res: Response) => setCookieOf(res, "comu_session");

/** ログインを最後まで通す。ブラウザと同じように、/login で付いた印をコールバックへ持って行く。 */
async function login(user: FakeUserKey, options: { returnTo?: string; cookie?: string } = {}) {
  const { authorizeUrl, loginCookie } = await startLogin(options.returnTo);
  const callbackPath = await approveAtIdp(authorizeUrl, user);
  const res = await app.request(callbackPath, {
    headers: cookies({ login: loginCookie, session: options.cookie }),
  });
  expect(res.status).toBe(302);
  const setCookie = sessionSetCookie(res) ?? "";
  return { res, callbackPath, loginCookie, setCookie, cookie: cookieValue(setCookie) };
}

async function probe(cookieHeader: string | null) {
  const res = await app.request("/probe", {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { principal: unknown }).principal;
}

const probeSession = (cookie: string) => probe(`comu_session=${cookie}`);

function sha256Hex(value: string): string {
  return new Bun.CryptoHasher("sha256").update(value).digest("hex");
}

const sessionKeyOf = (cookie: string) => `auth:session:${sha256Hex(cookie)}`;

const sessionKeys = () => redis.keys("auth:session:*");

/** コールバックは、通っても通らなくても、ブラウザの印（comu_login）を消す。 */
function expectLoginCookieCleared(res: Response) {
  const cleared = setCookieOf(res, "comu_login") ?? "missing";
  expect(cookieValue(cleared)).toBe("");
  expect(cookieAttributes(cleared)).toContain("max-age=0");
  expect(cookieAttributes(cleared)).toContain("path=/api/auth");
}

function expectLoginFailed(res: Response) {
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("/?login=failed");
  expect(sessionSetCookie(res)).toBeUndefined();
  expectLoginCookieCleared(res);
}

test("GET /login は、PKCE・state・nonce を付けて IdP へ送り、途中の状態を 10 分だけ Redis に置く", async () => {
  const { authorizeUrl, loginCookie } = await startLogin("/rooms");

  expect(`${authorizeUrl.origin}${authorizeUrl.pathname}`).toBe(
    `${process.env.OIDC_ISSUER}/authorize`,
  );
  const q = authorizeUrl.searchParams;
  expect(q.get("response_type")).toBe("code");
  expect(q.get("client_id")).toBe(process.env.OIDC_CLIENT_ID ?? "");
  expect(q.get("redirect_uri")).toBe(`${publicOrigin}/api/auth/callback`);
  expect(q.get("scope")).toBe("openid profile email");
  expect(q.get("code_challenge_method")).toBe("S256");
  expect(q.get("code_challenge")).toBeTruthy();
  expect(q.get("state")).toBeTruthy();
  expect(q.get("nonce")).toBeTruthy();

  const keys = await redis.keys("*");
  expect(keys).toHaveLength(1);
  const key = keys[0] ?? "";
  expect(key).toStartWith("auth:login:");
  const ttl = await redis.ttl(key);
  expect(ttl).toBeGreaterThan(590);
  expect(ttl).toBeLessThanOrEqual(600);

  const pending = JSON.parse((await redis.get(key)) ?? "{}");
  expect(Object.keys(pending).sort()).toEqual(["browserHash", "codeVerifier", "nonce", "returnTo"]);
  expect(pending.browserHash).toBe(sha256Hex(loginCookie));
  expect(pending.returnTo).toBe("/rooms");
  expect(pending.nonce).toBe(q.get("nonce"));
  // verifier は IdP にもブラウザにも出さない（出すのは challenge だけ）
  expect(authorizeUrl.href).not.toContain(pending.codeVerifier);
});

test("管理者のグループに入っている利用者は isAdmin が true になり、利用者の行ができる", async () => {
  const before = Date.now();
  const { res, cookie } = await login("admin");
  expect(res.headers.get("location")).toBe("/");

  const principal = userPrincipalSchema.parse(await probeSession(cookie));
  const user = await db.user.findUniqueOrThrow({ where: { oidcSubject: fakeUsers.admin.sub } });
  expect(principal).toEqual({
    kind: "user",
    userId: user.id,
    name: fakeUsers.admin.name,
    email: fakeUsers.admin.email,
    isAdmin: true,
  });
  expect(user).toMatchObject({
    name: fakeUsers.admin.name,
    email: fakeUsers.admin.email,
    isAdmin: true,
  });
  expect(user.lastLoginAt.getTime()).toBeGreaterThanOrEqual(before - 1);
});

test("グループに入っていない利用者は isAdmin が false", async () => {
  const { cookie } = await login("member");

  const principal = userPrincipalSchema.parse(await probeSession(cookie));
  expect(principal).toMatchObject({
    name: fakeUsers.member.name,
    email: fakeUsers.member.email,
    isAdmin: false,
  });
  const user = await db.user.findUniqueOrThrow({ where: { oidcSubject: fakeUsers.member.sub } });
  expect(user.isAdmin).toBe(false);
});

test("同じ利用者の 2 度目のログインは、同じ行を IdP の今の値で書き直す（行は増えない）", async () => {
  const first = userPrincipalSchema.parse(await probeSession((await login("admin")).cookie));
  const old = new Date("2020-01-01T00:00:00Z");
  await db.user.update({
    where: { id: first.userId },
    data: { name: "古い名前", email: null, isAdmin: false, lastLoginAt: old },
  });

  const second = userPrincipalSchema.parse(await probeSession((await login("admin")).cookie));

  expect(second).toEqual(first);
  expect(await db.user.count()).toBe(1);
  const user = await db.user.findUniqueOrThrow({ where: { id: first.userId } });
  expect(user).toMatchObject({
    name: fakeUsers.admin.name,
    email: fakeUsers.admin.email,
    isAdmin: true,
  });
  expect(user.lastLoginAt.getTime()).toBeGreaterThan(old.getTime());

  await login("member");
  expect(await db.user.count()).toBe(2);
});

test("returnTo が comu の中のパスなら、ログインの後にそこへ戻る", async () => {
  const { res, cookie } = await login("member", { returnTo: "/rooms/1?tab=devices#top" });

  expect(res.headers.get("location")).toBe("/rooms/1?tab=devices#top");
  expect(await probeSession(cookie)).not.toBeNull();
});

test("外のサイトへ飛ばす returnTo は捨てて、/ へ戻す", async () => {
  const evil = [
    "//evil.example",
    "https://evil.example",
    "/\\evil",
    "/\\/evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "evil.example",
    "javascript:alert(1)",
    "",
  ];
  for (const returnTo of evil) {
    const { res, cookie } = await login("member", { returnTo });
    expect([returnTo, res.headers.get("location")]).toEqual([returnTo, "/"]);
    expect(await probeSession(cookie)).not.toBeNull();
  }
});

test("同じコールバックをもう 1 度送っても通らない（state は 1 度しか使えない）", async () => {
  const { callbackPath, loginCookie, cookie } = await login("admin");
  expect(await sessionKeys()).toHaveLength(1);

  expectLoginFailed(await app.request(callbackPath, { headers: cookies({ login: loginCookie }) }));

  expect(await sessionKeys()).toEqual([sessionKeyOf(cookie)]);
  expect(await db.user.count()).toBe(1);
});

test("同じコールバックが同時に 2 つ来ても、通るのは 1 つだけ", async () => {
  const { authorizeUrl, loginCookie } = await startLogin();
  const callbackPath = await approveAtIdp(authorizeUrl, "admin");
  const headers = cookies({ login: loginCookie });

  const responses = await Promise.all([
    app.request(callbackPath, { headers }),
    app.request(callbackPath, { headers }),
  ]);

  const locations = responses.map((res) => res.headers.get("location")).sort();
  expect(locations).toEqual(["/", "/?login=failed"]);
  expect(await sessionKeys()).toHaveLength(1);
});

test("知らない state・state の無いコールバックは通らない", async () => {
  const { authorizeUrl, loginCookie } = await startLogin();
  const forged = new URL(await approveAtIdp(authorizeUrl, "admin"), publicOrigin);
  const headers = cookies({ login: loginCookie });

  forged.searchParams.set("state", "unknown-state");
  expectLoginFailed(await app.request(`${forged.pathname}${forged.search}`, { headers }));

  forged.searchParams.delete("state");
  expectLoginFailed(await app.request(`${forged.pathname}${forged.search}`, { headers }));

  expectLoginFailed(await app.request("/api/auth/callback", { headers }));

  expect(await sessionKeys()).toEqual([]);
  expect(await db.user.count()).toBe(0);
});

test("期限が切れた state は通らない", async () => {
  const { authorizeUrl, loginCookie } = await startLogin();
  const callbackPath = await approveAtIdp(authorizeUrl, "admin");
  for (const key of await redis.keys("auth:login:*")) await redis.del(key);

  expectLoginFailed(await app.request(callbackPath, { headers: cookies({ login: loginCookie }) }));
  expect(await db.user.count()).toBe(0);
});

test("IdP が error=access_denied で戻したら通らず、その state はもう使えない", async () => {
  const { authorizeUrl, loginCookie } = await startLogin();
  const state = authorizeUrl.searchParams.get("state") ?? "";
  const headers = cookies({ login: loginCookie });

  expectLoginFailed(
    await app.request(`/api/auth/callback?error=access_denied&state=${encodeURIComponent(state)}`, {
      headers,
    }),
  );
  expect(await redis.keys("auth:login:*")).toEqual([]);

  // 断られた後で、同じ state の正しいコールバックが来ても通さない
  expectLoginFailed(await app.request(await approveAtIdp(authorizeUrl, "admin"), { headers }));
  expect(await sessionKeys()).toEqual([]);
  expect(await db.user.count()).toBe(0);
});

test("別のログインのコードを、自分の state と組み合わせても通らない（PKCE）", async () => {
  const mine = await startLogin();
  const theirs = await startLogin();
  const others = new URL(await approveAtIdp(theirs.authorizeUrl, "admin"), publicOrigin);
  others.searchParams.set("state", mine.authorizeUrl.searchParams.get("state") ?? "");

  // 印は自分の state と合っているので、ここで止めるのは PKCE
  expectLoginFailed(
    await app.request(`${others.pathname}${others.search}`, {
      headers: cookies({ login: mine.loginCookie }),
    }),
  );
  expect(await sessionKeys()).toEqual([]);
  expect(await db.user.count()).toBe(0);
});

test("GET /login は、ブラウザの印（comu_login）を HttpOnly・Secure・SameSite=Lax・Path=/api/auth で 10 分だけ付ける", async () => {
  const first = await startLogin();

  // 32 バイトの乱数の base64url
  expect(first.loginCookie).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(cookieAttributes(first.loginSetCookie)).toEqual(
    ["httponly", "max-age=600", "path=/api/auth", "samesite=lax", "secure"].sort(),
  );

  const second = await startLogin();
  expect(second.loginCookie).not.toBe(first.loginCookie);
});

test("コールバックが通ったら、ブラウザの印（comu_login）は消す", async () => {
  const { res, cookie } = await login("admin");

  expect(res.headers.get("location")).toBe("/");
  expectLoginCookieCleared(res);
  expect(await probeSession(cookie)).not.toBeNull();
});

test("ブラウザの印（comu_login）が無い・違うコールバックは通らず、その state はもう使えない", async () => {
  for (const wrong of [undefined, "", "A".repeat(43), "garbage"]) {
    const started = await startLogin();
    const callbackPath = await approveAtIdp(started.authorizeUrl, "admin");

    expectLoginFailed(await app.request(callbackPath, { headers: cookies({ login: wrong }) }));
    // 断った後で、正しい印を付けて送り直しても通さない
    expectLoginFailed(
      await app.request(callbackPath, { headers: cookies({ login: started.loginCookie }) }),
    );
  }

  expect(await redis.keys("*")).toEqual([]);
  expect(await db.user.count()).toBe(0);
});

test("他人が始めたログインのコールバックを踏まされても、その人としてログインしない（ログイン CSRF）", async () => {
  // 攻める側: 自分のブラウザでログインを始め、IdP で自分を選んで、コールバックの URL を手に入れる
  const attacker = await startLogin();
  const attackerCallback = await approveAtIdp(attacker.authorizeUrl, "admin");
  // 踏まされる側: 自分でもログインを始めていて、印を持っている
  const victim = await startLogin();

  expectLoginFailed(
    await app.request(attackerCallback, { headers: cookies({ login: victim.loginCookie }) }),
  );
  expect(await sessionKeys()).toEqual([]);
  expect(await db.user.count()).toBe(0);

  // 印を持っていないブラウザ（ログインを始めていない）でも同じ
  const again = await startLogin();
  expectLoginFailed(await app.request(await approveAtIdp(again.authorizeUrl, "admin")));
  expect(await sessionKeys()).toEqual([]);
  expect(await db.user.count()).toBe(0);
});

test("同じブラウザでログインを始め直すと、前の state は通らず、新しい方だけが通る", async () => {
  const first = await startLogin();
  const second = await startLogin(); // ブラウザの印は、こちらで上書きされる
  const headers = cookies({ login: second.loginCookie });

  expectLoginFailed(
    await app.request(await approveAtIdp(first.authorizeUrl, "member"), { headers }),
  );

  const res = await app.request(await approveAtIdp(second.authorizeUrl, "member"), { headers });
  expect(res.headers.get("location")).toBe("/");
  expect(await probeSession(cookieValue(sessionSetCookie(res) ?? ""))).toMatchObject({
    name: fakeUsers.member.name,
  });
});

test("セッションの Cookie は HttpOnly・Secure・SameSite=Lax・Path=/ で、30 日もつ", async () => {
  const { setCookie, cookie } = await login("member");

  // 32 バイトの乱数の base64url
  expect(cookie).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(cookieAttributes(setCookie)).toEqual(
    ["httponly", `max-age=${30 * DAY}`, "path=/", "samesite=lax", "secure"].sort(),
  );

  const other = await login("member");
  expect(other.cookie).not.toBe(cookie);
});

test("Redis には Cookie の値そのものを置かない（鍵は SHA-256、全部 auth: で始まる）", async () => {
  const pending = await startLogin(); // 途中のログインの鍵も残した状態で確かめる
  const { cookie } = await login("admin");
  expect(pending.loginCookie).toMatch(/^[A-Za-z0-9_-]{43}$/);

  const keys = await redis.keys("*");
  expect(keys).toContain(sessionKeyOf(cookie));
  expect(keys).toHaveLength(2);
  for (const key of keys) {
    expect(key).toStartWith("auth:");
    const value = (await redis.get(key)) ?? "";
    // セッションの Cookie も、ログインの途中の印（comu_login）も、そのままでは置かない
    for (const secret of [cookie, pending.loginCookie]) {
      expect(key).not.toContain(secret);
      expect(value).not.toContain(secret);
    }
  }

  const stored = JSON.parse((await redis.get(sessionKeyOf(cookie))) ?? "null");
  expect(stored).toEqual(userPrincipalSchema.parse(await probeSession(cookie)));
});

test("セッションの期限は 30 日で、使うたびに延びる", async () => {
  const { cookie } = await login("member");
  const key = sessionKeyOf(cookie);
  expect(await redis.ttl(key)).toBeGreaterThan(30 * DAY - 10);

  await redis.expire(key, 100);
  expect(await probeSession(cookie)).not.toBeNull();

  const ttl = await redis.ttl(key);
  expect(ttl).toBeGreaterThan(30 * DAY - 10);
  expect(ttl).toBeLessThanOrEqual(30 * DAY);
});

test("POST /logout はセッションを消し、Cookie も消す。前の Cookie はもう使えない", async () => {
  const { cookie } = await login("admin");
  const other = await login("member");

  const res = await app.request("/api/auth/logout", {
    method: "POST",
    headers: { cookie: `comu_session=${cookie}` },
  });

  expect(res.status).toBe(204);
  const cleared = sessionSetCookie(res) ?? "";
  expect(cookieValue(cleared)).toBe("");
  expect(cleared).toContain("Max-Age=0");
  expect(cleared).toContain("Path=/");
  expect(await probeSession(cookie)).toBeNull();
  // ほかのセッションは残る
  expect(await sessionKeys()).toEqual([sessionKeyOf(other.cookie)]);
  expect(await probeSession(other.cookie)).not.toBeNull();
});

test("ログインしていなくても、POST /logout は 204 を返す", async () => {
  const none = await app.request("/api/auth/logout", { method: "POST" });
  expect(none.status).toBe(204);

  for (const cookie of ["garbage", "A".repeat(43)]) {
    const res = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { cookie: `comu_session=${cookie}` },
    });
    expect(res.status).toBe(204);
    expect(cookieValue(sessionSetCookie(res) ?? "x")).toBe("");
  }
});

test("Cookie が無い・知らない・形が違う時は、送り主は null", async () => {
  const { cookie } = await login("admin");

  expect(await probe(null)).toBeNull();
  expect(await probe("other=1")).toBeNull();
  expect(await probeSession("")).toBeNull();
  expect(await probeSession("A".repeat(43))).toBeNull(); // 形は合うが、知らない
  expect(await probeSession("short")).toBeNull();
  expect(await probeSession(`${cookie}x`)).toBeNull();
  expect(await probeSession(cookie.slice(1))).toBeNull();
  expect(await probeSession("*".repeat(43))).toBeNull();
  expect(await probeSession(sessionKeyOf(cookie))).toBeNull(); // Redis の鍵を知っていても入れない
  expect(await probeSession(sessionKeyOf(cookie).slice("auth:session:".length))).toBeNull();

  // 断っても、Redis に余計な鍵は増えない
  expect(await redis.keys("*")).toEqual([sessionKeyOf(cookie)]);
  expect(await probeSession(cookie)).not.toBeNull();
});

test("Redis のセッションの中身が読めない形なら、null を返して消す", async () => {
  const { cookie } = await login("admin");
  const key = sessionKeyOf(cookie);

  await redis.set(key, "not json", "EX", 100);
  expect(await probeSession(cookie)).toBeNull();
  expect(await redis.exists(key)).toBe(false);

  await redis.set(key, JSON.stringify({ kind: "user", userId: "x" }), "EX", 100);
  expect(await probeSession(cookie)).toBeNull();
  expect(await redis.exists(key)).toBe(false);
});

test("ログインし直すと、前のセッションは消える", async () => {
  const first = await login("admin");
  const second = await login("member", { cookie: first.cookie });

  expect(second.cookie).not.toBe(first.cookie);
  expect(await probeSession(first.cookie)).toBeNull();
  expect(await probeSession(second.cookie)).toMatchObject({ name: fakeUsers.member.name });
  expect(await sessionKeys()).toEqual([sessionKeyOf(second.cookie)]);
});
