// idp-down.test.ts が、別のプロセスで動かす（環境変数はプロセスの始めに 1 度だけ読むので、試験の中では変えられない）。
// OIDC_ISSUER の先でまだ何も待ち受けていない状態で読み込み、ログインを試し、IdP を起こしてからもう 1 度試す。
import { startFakeOidc } from "@comu/fake-oidc";
import { Hono } from "hono";
import { env } from "../../platform/env";
import type { AppEnv } from "../../platform/principal";
import { redis } from "../../platform/redis";
import { authRoutes } from "./index";

const app = new Hono<AppEnv>().route("/api/auth", authRoutes);

async function tryLogin() {
  const res = await app.request("/api/auth/login");
  return {
    status: res.status,
    location: res.headers.get("location"),
    setsLoginCookie: res.headers.getSetCookie().some((line) => line.startsWith("comu_login=")),
  };
}

console.error = () => {};
const whileDown = await tryLogin();
const idp = await startFakeOidc({
  port: Number(new URL(env.OIDC_ISSUER).port),
  clientId: env.OIDC_CLIENT_ID,
  clientSecret: env.OIDC_CLIENT_SECRET,
  redirectUris: [`${env.PUBLIC_ORIGIN}/api/auth/callback`],
});
const afterStart = await tryLogin();
await idp.stop();
redis.close();

console.log(JSON.stringify({ whileDown, afterStart }));
