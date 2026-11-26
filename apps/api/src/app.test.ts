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

// --- タブレットのアプリ（APK）の画面からの呼び出し（別の origin） ---

test("タブレットのアプリの origin からの下調べ（preflight）に、端末トークンのヘッダを許すと答える", async () => {
  const res = await app.request("/api/realtime/ticket", {
    method: "OPTIONS",
    headers: {
      origin: TABLET_APP_ORIGIN,
      "access-control-request-method": "POST",
      "access-control-request-headers": "authorization,content-type",
    },
  });

  expect(res.status).toBe(204);
  expect(res.headers.get("access-control-allow-origin")).toBe(TABLET_APP_ORIGIN);
  expect(res.headers.get("access-control-allow-headers")).toBe("Authorization,Content-Type");
  expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  // Cookie は通さない
  expect(res.headers.get("access-control-allow-credentials")).toBeNull();
});

test("タブレットのアプリの origin には、断る返事でも、読んでよいと答える", async () => {
  const res = await app.request("/api/rooms", {
    headers: { origin: TABLET_APP_ORIGIN, authorization: "Bearer no-such-token" },
  });

  expect(res.status).toBe(401);
  expect(res.headers.get("access-control-allow-origin")).toBe(TABLET_APP_ORIGIN);
});

test("ほかの origin には、読んでよいと答えない", async () => {
  const res = await app.request("/api/me", { headers: { origin: "https://evil.example" } });

  expect(res.status).toBe(200);
  expect(res.headers.get("access-control-allow-origin")).toBeNull();
});

test("タブレットのアプリの origin からの、本文の無い POST は通る（Cookie が無い時だけ）", async () => {
  const fromApp = await app.request("/api/pairing", {
    method: "POST",
    headers: { origin: TABLET_APP_ORIGIN },
  });
  expect(fromApp.status).toBe(201);

  const withCookie = await app.request("/api/pairing", {
    method: "POST",
    headers: { origin: TABLET_APP_ORIGIN, cookie: "comu_session=anything" },
  });
  expect(withCookie.status).toBe(403);

  const fromElsewhere = await app.request("/api/pairing", {
    method: "POST",
    headers: { origin: "https://evil.example" },
  });
  expect(fromElsewhere.status).toBe(403);
});
