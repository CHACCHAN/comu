// 開発用に、作り物の IdP を 3001 で起動する（`bun dev` が api・web と一緒に上げる）。
// ブラウザは Caddy 経由（<PUBLIC_ORIGIN>/dev-oidc/authorize）で開き、api は同じコンテナの中から直接つなぐ。
import { startFakeOidc } from "./index";

const PORT = 3001;
const BASE_PATH = "/dev-oidc";
const issuer = `http://localhost:${PORT}${BASE_PATH}`;
const publicOrigin = requireEnv("PUBLIC_ORIGIN").replace(/\/$/, "");

if (process.env.OIDC_ISSUER !== issuer) {
  console.log(`OIDC_ISSUER が ${issuer} ではないので、試験用の IdP は起動しません。`);
} else {
  await startFakeOidc({
    port: PORT,
    basePath: BASE_PATH,
    authorizationEndpoint: `${publicOrigin}${BASE_PATH}/authorize`,
    clientId: requireEnv("OIDC_CLIENT_ID"),
    clientSecret: requireEnv("OIDC_CLIENT_SECRET"),
    redirectUris: [`${publicOrigin}/api/auth/callback`],
  });
  console.log(`試験用の IdP: ${issuer}`);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} が無い`);
  return value;
}
