// 「誰からのリクエストか」を運ぶ型と、ルートの入口で確かめるミドルウェア。
// principal を決めて入れるのは app.ts（auth と devices に聞く）。モジュールは、ここの require* だけを使う。
import type { DevicePrincipal, Principal, UserPrincipal } from "@comu/shared";
import { createMiddleware } from "hono/factory";
import { jsonError } from "./http";

/** api の Hono が持つ変数。ルートを作る時は `new Hono<AppEnv>()` にする。 */
export type AppEnv = {
  Variables: {
    /** リクエストの送り主。ログインもペアリングもしていなければ null。 */
    principal: Principal | null;
  };
};

/** 利用者か端末なら通す。後ろでは `c.get("principal")` が null でない。 */
export const requirePrincipal = createMiddleware<{ Variables: { principal: Principal } }>(
  async (c, next) => {
    if (!c.get("principal")) return unauthenticated(c);
    await next();
  },
);

/** ログインした利用者なら通す。後ろでは `c.get("user")` が使える。 */
export const requireUser = createMiddleware<AppEnv & { Variables: { user: UserPrincipal } }>(
  async (c, next) => {
    const principal = c.get("principal");
    if (!principal) return unauthenticated(c);
    if (principal.kind !== "user") return forbidden(c, "利用者のログインが要る");
    c.set("user", principal);
    await next();
  },
);

/** 管理者なら通す。後ろでは `c.get("user")` が使える。 */
export const requireAdmin = createMiddleware<AppEnv & { Variables: { user: UserPrincipal } }>(
  async (c, next) => {
    const principal = c.get("principal");
    if (!principal) return unauthenticated(c);
    if (principal.kind !== "user" || !principal.isAdmin) return forbidden(c, "管理者だけができる");
    c.set("user", principal);
    await next();
  },
);

/** 端末トークンで来た端末なら通す。後ろでは `c.get("device")` が使える。 */
export const requireDevice = createMiddleware<AppEnv & { Variables: { device: DevicePrincipal } }>(
  async (c, next) => {
    const principal = c.get("principal");
    if (!principal) return unauthenticated(c);
    if (principal.kind !== "device") return forbidden(c, "端末（タブレット）だけができる");
    c.set("device", principal);
    await next();
  },
);

function unauthenticated(c: Parameters<typeof jsonError>[0]) {
  return jsonError(c, 401, "unauthenticated", "ログインかペアリングが要る");
}

function forbidden(c: Parameters<typeof jsonError>[0], message: string) {
  return jsonError(c, 403, "forbidden", message);
}
