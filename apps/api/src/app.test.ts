import { expect, test } from "bun:test";
import { healthResponseSchema, TABLET_APP_ORIGIN } from "@comu/shared";
import { app } from "./app";

test("GET /api/health は、DB と Redis に届けば 200 を返す", async () => {
  const res = await app.request("/api/health");

  expect(res.status).toBe(200);
  expect(healthResponseSchema.parse(await res.json())).toEqual({
    status: "ok",
    checks: { db: true, redis: true },
  });
});

test("GET /api/health は、DB に届かなければ 503 を返す", async () => {
  // DB の接続は起動の時に決まるので、届かない接続先を渡した別のプロセスで確かめる
  const child = Bun.spawnSync(["bun", "-e", HEALTH_ONCE], {
    cwd: `${import.meta.dir}/..`,
    env: { ...process.env, DATABASE_URL: "postgresql://comu:comu@127.0.0.1:9/comu" },
    stdout: "pipe",
    stderr: "pipe",
  });

  expect(child.stderr.toString()).toBe("");
  const { status, body } = JSON.parse(child.stdout.toString());
  expect(status).toBe(503);
  expect(healthResponseSchema.parse(body)).toEqual({
    status: "degraded",
    checks: { db: false, redis: true },
  });
});

const HEALTH_ONCE = `
  const { app } = await import("./src/app.ts");
  const res = await app.request("/api/health");
  console.log(JSON.stringify({ status: res.status, body: await res.json() }));
  process.exit(0);
`;

// --- タブレットのアプリ（APK）の中の「つながりません」のページからの呼び出し（別の origin） ---
// アプリは、サーバーの画面を開く（同じ origin）。別の origin から来るのは、サーバーが戻ったかを確かめる health だけ

test("タブレットのアプリの中のページは、health だけ読める", async () => {
  const res = await app.request("/api/health", { headers: { origin: TABLET_APP_ORIGIN } });

  expect(res.status).toBe(200);
  expect(res.headers.get("access-control-allow-origin")).toBe(TABLET_APP_ORIGIN);
  // Cookie は通さない
  expect(res.headers.get("access-control-allow-credentials")).toBeNull();
});

test("health のほかは、タブレットのアプリの中のページからも読めない", async () => {
  const me = await app.request("/api/me", { headers: { origin: TABLET_APP_ORIGIN } });
  expect(me.headers.get("access-control-allow-origin")).toBeNull();

  // 端末トークンのヘッダを付ける呼び出しは、下調べ（preflight）で断られる
  const preflight = await app.request("/api/rooms", {
    method: "OPTIONS",
    headers: {
      origin: TABLET_APP_ORIGIN,
      "access-control-request-method": "GET",
      "access-control-request-headers": "authorization",
    },
  });
  expect(preflight.headers.get("access-control-allow-origin")).toBeNull();
});

test("ほかの origin には、health も、読んでよいと答えない", async () => {
  const res = await app.request("/api/health", { headers: { origin: "https://evil.example" } });

  expect(res.status).toBe(200);
  expect(res.headers.get("access-control-allow-origin")).toBeNull();
});

test("本文の無い POST は、同じ origin からだけ通る", async () => {
  const fromScreen = await app.request("/api/pairing", {
    method: "POST",
    headers: { origin: "https://comu.test" },
  });
  expect(fromScreen.status).toBe(201);

  for (const origin of [TABLET_APP_ORIGIN, "https://evil.example"]) {
    const res = await app.request("/api/pairing", { method: "POST", headers: { origin } });
    expect(res.status).toBe(403);
  }
});
