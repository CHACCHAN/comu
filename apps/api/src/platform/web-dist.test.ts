import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { readWebBuild, serveWebDist } from "./web-dist";

let dir: string;
let app: Hono;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "comu-web-dist-"));
  await mkdir(join(dir, "dist/assets"), { recursive: true });
  await writeFile(join(dir, "dist/index.html"), "<!doctype html><title>comu</title>");
  await writeFile(join(dir, "dist/favicon.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  await writeFile(join(dir, "dist/manifest.webmanifest"), '{"name":"comu"}');
  await writeFile(join(dir, "dist/assets/index-abc123.js"), "console.log('comu')");
  // dist の外にある、見せてはいけないファイル
  await writeFile(join(dir, "secret.txt"), "見せない");

  app = new Hono()
    .get("/api/health", (c) => c.json({ status: "ok" }))
    .use(serveWebDist(join(dir, "dist")))
    .notFound((c) => c.json({ error: "not_found" }, 404));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("serveWebDist", () => {
  test("/ は、画面の入口を返す。毎回確かめさせる", async () => {
    const response = await app.request("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("cache-control")).toBe("no-cache");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(await response.text()).toContain("<title>comu</title>");
  });

  test("画面の中の道（拡張子が無い）も、画面の入口を返す", async () => {
    const response = await app.request("/manage/rooms");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<title>comu</title>");
  });

  test("名前に中身の印が入ったファイルは、ずっと覚えさせる", async () => {
    const response = await app.request("/assets/index-abc123.js");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("javascript");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe("console.log('comu')");
  });

  test("PWA の manifest は、manifest の形で返す。毎回確かめさせる", async () => {
    const response = await app.request("/manifest.webmanifest");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/manifest+json");
    expect(response.headers.get("cache-control")).toBe("no-cache");
    expect(await response.json()).toEqual({ name: "comu" });
  });

  test("ほかのファイルは、毎回確かめさせる", async () => {
    const response = await app.request("/favicon.svg");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-cache");
  });

  test("拡張子があるのに無いファイルには、入口を返さない", async () => {
    const response = await app.request("/assets/index-old.js");
    expect(response.status).toBe(404);
  });

  test("HEAD には、中身を付けずに答える", async () => {
    const response = await app.request("/", { method: "HEAD" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  test("api の道は通り過ぎる（無い api は、画面ではなく 404）", async () => {
    expect((await app.request("/api/health")).status).toBe(200);
    const missing = await app.request("/api/nothing");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "not_found" });
  });

  test("GET と HEAD のほかは通り過ぎる", async () => {
    expect((await app.request("/", { method: "POST" })).status).toBe(404);
  });

  test("dist の外のファイルは返さない", async () => {
    for (const path of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/assets/%2e%2e/%2e%2e/secret.txt",
    ]) {
      const response = await app.request(path);
      expect(await response.text()).not.toContain("見せない");
    }
  });

  test("壊れた道（% の後ろが変）は、404", async () => {
    expect((await app.request("/%E0%A4%A")).status).toBe(404);
  });
});

describe("readWebBuild", () => {
  test("入口の HTML に入っている、画面の版を読む", async () => {
    const built = join(dir, "built");
    await mkdir(built);
    await writeFile(
      join(built, "index.html"),
      '<!doctype html><head><meta name="comu-build" content="mb1x2y3z" /></head>',
    );
    expect(await readWebBuild(built)).toBe("mb1x2y3z");
  });

  test("版が入っていない・画面を配っていない・ファイルが無い時は、null", async () => {
    expect(await readWebBuild(join(dir, "dist"))).toBeNull();
    expect(await readWebBuild(undefined)).toBeNull();
    expect(await readWebBuild(join(dir, "nothing"))).toBeNull();
  });
});
