// フェーズ 1 の受け入れ試験。app.ts を通して、ログインからペアリングした端末が api を呼ぶまでを確かめる。
// モジュールごとの細かい場合分けは、各モジュールの試験にある。
import { beforeEach, expect, test } from "bun:test";
import {
  approvePairingResponseSchema,
  claimPairingResponseSchema,
  deviceListResponseSchema,
  errorResponseSchema,
  meResponseSchema,
  roomResponseSchema,
  startPairingResponseSchema,
} from "@comu/shared";
import { resetDb, resetRedis } from "../test/helpers";
import { app } from "./app";

const ORIGIN = process.env.PUBLIC_ORIGIN ?? "";

beforeEach(async () => {
  await resetDb();
  await resetRedis();
});

/** 作り物の IdP でログインして、セッションの Cookie を返す。 */
async function login(user: "admin" | "member"): Promise<string> {
  const start = await app.request("/api/auth/login");
  expect(start.status).toBe(302);
  // ログインを始めたブラウザの印（comu_login）。callback に同じものを持っていく
  const loginCookie = cookieNamed(start, "comu_login");

  const idp = new URL(start.headers.get("location") ?? "");
  idp.searchParams.set("user", user);
  const back = await fetch(idp, { redirect: "manual" });
  const callback = new URL(back.headers.get("location") ?? "");

  const done = await app.request(`${callback.pathname}${callback.search}`, {
    headers: { cookie: loginCookie },
  });
  expect(done.status).toBe(302);
  expect(done.headers.get("location")).toBe("/");
  return cookieNamed(done, "comu_session");
}

/** 返事の Set-Cookie から、`名前=値` の形で取り出す。 */
function cookieNamed(res: Response, name: string): string {
  const pair = res.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .find((p) => p.startsWith(`${name}=`) && p.length > name.length + 1);
  if (!pair) throw new Error(`${name} の Cookie が無い`);
  return pair;
}

/** 本文の無い POST。ブラウザと同じく Origin を付ける（無いと CSRF の検査が断る）。 */
function post(headers: Record<string, string> = {}): RequestInit {
  return { method: "POST", headers: { origin: ORIGIN, ...headers } };
}

function json(body: unknown, headers: Record<string, string> = {}): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  };
}

async function me(headers: Record<string, string>) {
  const res = await app.request("/api/me", { headers });
  expect(res.status).toBe(200);
  return meResponseSchema.parse(await res.json()).principal;
}

test("ログインしていなければ、/api/me の principal は null で、部屋の一覧は 401", async () => {
  expect(await me({})).toBeNull();

  const rooms = await app.request("/api/rooms");
  expect(rooms.status).toBe(401);
  expect(errorResponseSchema.parse(await rooms.json()).error.code).toBe("unauthenticated");
});

test("管理者がログインし、番号でペアリングしたタブレットが、端末トークンで api を呼べる", async () => {
  const cookie = await login("admin");
  expect(await me({ cookie })).toMatchObject({ kind: "user", isAdmin: true });

  const created = await app.request("/api/rooms", json({ name: "リビング" }, { cookie }));
  expect(created.status).toBe(201);
  const { room } = roomResponseSchema.parse(await created.json());

  // タブレット: 番号をもらう（まだ誰でもない）
  const started = await app.request("/api/pairing", post());
  expect(started.status).toBe(201);
  const pairing = startPairingResponseSchema.parse(await started.json());

  const waiting = await app.request(
    "/api/pairing/claim",
    json({ pairingSecret: pairing.pairingSecret }),
  );
  expect(claimPairingResponseSchema.parse(await waiting.json()).status).toBe("pending");

  // 管理者: 番号を入れて承認する
  const approved = await app.request(
    "/api/pairing/approve",
    json({ code: pairing.code, name: "リビングのタブレット", roomId: room.id }, { cookie }),
  );
  expect(approved.status).toBe(201);
  const { device } = approvePairingResponseSchema.parse(await approved.json());

  // タブレット: トークンを受け取り、以後はヘッダで名乗る
  const claimed = claimPairingResponseSchema.parse(
    await (
      await app.request("/api/pairing/claim", json({ pairingSecret: pairing.pairingSecret }))
    ).json(),
  );
  if (claimed.status !== "approved") throw new Error("承認されていない");
  const authorization = `Bearer ${claimed.deviceToken}`;

  expect(await me({ authorization })).toEqual({
    kind: "device",
    deviceId: device.id,
    name: "リビングのタブレット",
    roomId: room.id,
  });

  const devices = await app.request("/api/devices", { headers: { authorization } });
  expect(devices.status).toBe(200);
  expect(deviceListResponseSchema.parse(await devices.json()).devices.map((d) => d.id)).toEqual([
    device.id,
  ]);

  // 端末は管理できない
  const forbidden = await app.request("/api/rooms", json({ name: "寝室" }, { authorization }));
  expect(forbidden.status).toBe(403);

  // 管理者が端末を消すと、トークンは使えなくなる
  const removed = await app.request(`/api/devices/${device.id}`, {
    method: "DELETE",
    headers: { cookie, origin: ORIGIN },
  });
  expect(removed.status).toBe(204);
  expect(await me({ authorization })).toBeNull();
});

test("管理者でない利用者は、一覧は見られるが、部屋を作れず、ペアリングも承認できない", async () => {
  const cookie = await login("member");
  expect(await me({ cookie })).toMatchObject({ kind: "user", isAdmin: false });

  expect((await app.request("/api/rooms", { headers: { cookie } })).status).toBe(200);
  expect((await app.request("/api/rooms", json({ name: "寝室" }, { cookie }))).status).toBe(403);

  const pairing = startPairingResponseSchema.parse(
    await (await app.request("/api/pairing", post())).json(),
  );
  const approve = await app.request(
    "/api/pairing/approve",
    json(
      { code: pairing.code, name: "x", roomId: "01900000-0000-7000-8000-0000000000a1" },
      { cookie },
    ),
  );
  expect(approve.status).toBe(403);
});

test("端末トークンのヘッダが付いていたら、Cookie があっても利用者としては扱わない", async () => {
  const cookie = await login("admin");

  const principal = await me({ cookie, authorization: "Bearer comu_dt_not-a-real-token" });

  expect(principal).toBeNull();
});

test("ログアウトすると、同じ Cookie では誰でもなくなる", async () => {
  const cookie = await login("admin");

  const out = await app.request("/api/auth/logout", post({ cookie }));

  expect(out.status).toBe(204);
  expect(await me({ cookie })).toBeNull();
});

test("壊れた JSON と、無い api も、失敗の返事の形はそろっている", async () => {
  const cookie = await login("admin");

  const broken = await app.request("/api/rooms", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie },
    body: "{oops",
  });
  expect(broken.status).toBe(400);
  expect(errorResponseSchema.parse(await broken.json()).error.code).toBe("invalid_request");

  const missing = await app.request("/api/no-such-thing");
  expect(missing.status).toBe(404);
  expect(errorResponseSchema.parse(await missing.json()).error.code).toBe("not_found");
});

test("別のサイトからのフォームの送信（CSRF）は断る", async () => {
  const cookie = await login("admin");

  const res = await app.request("/api/auth/logout", {
    method: "POST",
    headers: {
      cookie,
      origin: "https://evil.example",
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "",
  });

  expect(res.status).toBe(403);
  expect(errorResponseSchema.parse(await res.json()).error.code).toBe("forbidden");
  expect(await me({ cookie })).toMatchObject({ kind: "user" });
});
