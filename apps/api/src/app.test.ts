import { expect, test } from "bun:test";
import { healthResponseSchema } from "@comu/shared";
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
