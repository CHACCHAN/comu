// ビルド済みの画面（apps/web/dist）を配る。本番のイメージだけが使う（開発では Vite が配る）。
import { extname, resolve, sep } from "node:path";
import type { MiddlewareHandler } from "hono";

/**
 * 配っている画面の版。画面をビルドする時に、入口の HTML に入る（apps/web/vite.config.ts の `comu-build`）。
 * 画面を配っていない時（開発）と、読めない時は null。
 */
export async function readWebBuild(dist: string | undefined): Promise<string | null> {
  if (dist === undefined) return null;
  const html = await Bun.file(resolve(dist, "index.html"))
    .text()
    .catch(() => null);
  return html?.match(/<meta name="comu-build" content="([^"]+)"/)?.[1] ?? null;
}

/** 名前に中身の印（ハッシュ）が入っているファイルの置き場所。中身が変われば名前も変わるので、ずっと覚えさせてよい。 */
const HASHED_PREFIX = "/assets/";

/**
 * `dist` の中のファイルを返す。GET と HEAD だけに答え、`/api` は通り過ぎる。
 *   - ファイルがある → そのファイル
 *   - 拡張子の無い道（画面の中の道。例: /manage）→ 画面の入口（index.html）
 *   - 拡張子があるのに無い → 通り過ぎる（404。無いスクリプトに、入口の HTML を返さない）
 */
export function serveWebDist(dist: string): MiddlewareHandler {
  const root = resolve(dist);

  return async (c, next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") return next();

    let path: string;
    try {
      path = decodeURIComponent(new URL(c.req.url).pathname);
    } catch {
      return next();
    }
    if (path === "/api" || path.startsWith("/api/")) return next();

    const target = resolve(root, `.${path}`);
    // `..` で外へ出る道は、相手にしない
    if (target !== root && !target.startsWith(root + sep)) return next();

    const wantsFile = extname(path) !== "";
    const file = Bun.file(wantsFile ? target : resolve(root, "index.html"));
    if (!(await file.exists())) return next();

    return new Response(c.req.method === "HEAD" ? null : file, {
      headers: {
        "Content-Type": file.type,
        "Content-Length": String(file.size),
        // 入口の HTML は、毎回確かめさせる（新しい版を出した時に、古い画面が残らないように）
        "Cache-Control": path.startsWith(HASHED_PREFIX)
          ? "public, max-age=31536000, immutable"
          : "no-cache",
        "X-Content-Type-Options": "nosniff",
        // ほかのサイトの枠の中に、この画面を出させない
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "same-origin",
      },
    });
  };
}
