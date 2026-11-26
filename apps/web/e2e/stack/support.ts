// e2e の一式のうち、api と Vite 以外を受け持つ（Bun で動かす。Playwright の webServer が起動する）。
//   1. e2e 専用の DB（comu_e2e）を、無ければ作り、migration を当てる
//   2. 試験用の IdP を起動する
//   3. 試験の前の片付け（DB と Redis を空にする）を受ける口を開く
// api の試験の道具（apps/api/test）は使わない。api の中身には、DB と Redis の外からだけ触る。
import { startFakeOidc } from "@comu/fake-oidc";
import { RedisClient, SQL } from "bun";
import { apiEnv, idp, SUPPORT_PORT, stores } from "./env";

const { database, devDatabaseUrl, databaseUrl, redisUrl } = stores(process.env);

// 1. DB
const dev = new SQL(devDatabaseUrl);
const found = await dev`SELECT 1 FROM pg_database WHERE datname = ${database}`;
if (found.length === 0) await dev.unsafe(`CREATE DATABASE "${database}"`);
await dev.close();

const migrate = Bun.spawnSync(["bun", "run", "db:deploy"], {
  cwd: `${import.meta.dir}/../../../api`,
  env: { ...process.env, ...apiEnv(process.env) },
  stdout: "pipe",
  stderr: "pipe",
});
if (migrate.exitCode !== 0) {
  throw new Error(`prisma migrate deploy が失敗:\n${migrate.stdout}\n${migrate.stderr}`);
}

// 2. IdP。ブラウザは Vite のプロキシ越しに authorize を開き、api は直接つなぐ
await startFakeOidc({
  port: idp.port,
  basePath: idp.basePath,
  authorizationEndpoint: idp.authorizationEndpoint,
  clientId: idp.clientId,
  clientSecret: idp.clientSecret,
  redirectUris: [idp.redirectUri],
});

// 3. 片付け
const sql = new SQL(databaseUrl);
const redis = new RedisClient(redisUrl);

/** 全部のテーブル（migration の記録のほか）と、e2e の Redis を空にする。 */
async function reset(): Promise<void> {
  const tables: Array<{ tablename: string }> = await sql`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length > 0) {
    const names = tables.map((table) => `"${table.tablename}"`).join(", ");
    await sql.unsafe(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
  }
  await redis.send("FLUSHDB", []);
}

/**
 * 進行中のペアリングを、期限が切れたのと同じ状態にする（10 分は待てないので）。
 * api の devices モジュールが Redis に置く鍵の名前（devices:pairing:*）に頼っている。
 */
async function expirePairings(): Promise<void> {
  const keys = (await redis.send("KEYS", ["devices:pairing:*"])) as string[];
  if (keys.length > 0) await redis.send("DEL", keys);
}

Bun.serve({
  port: SUPPORT_PORT,
  hostname: "127.0.0.1",
  routes: {
    "/ready": new Response("ok"),
    "/reset": { POST: async () => Response.json(await reset().then(() => ({ ok: true }))) },
    "/expire-pairings": {
      POST: async () => Response.json(await expirePairings().then(() => ({ ok: true }))),
    },
  },
});
console.log(`e2e: 試験用の IdP ${idp.issuer}、片付けの口 ${SUPPORT_PORT}`);
