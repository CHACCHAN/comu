// 試験の前に 1 度だけ走る（bunfig.toml の preload）。
// 試験は本物の PostgreSQL・Redis を使うが、開発のデータには触らない: DB は「<元の名前>_test」、Redis は 1 番。
// 同時に別の所でも試験を回す時は、COMU_TEST_SLOT=1〜13 を付けて DB と Redis を分ける
// （Redis は 1 + 番号。15 番は e2e が使うので、14 は使えない）。
import { startFakeHomeAssistant } from "@comu/fake-home-assistant";
import { fakeUsers, startFakeOidc } from "@comu/fake-oidc";
import { SQL } from "bun";
import { setTestHomeAssistant } from "./home-assistant";

const slot = Number(process.env.COMU_TEST_SLOT ?? "0");
if (!Number.isInteger(slot) || slot < 0 || slot > 13) {
  throw new Error("COMU_TEST_SLOT は 0〜13");
}

const devDbUrl = new URL(requireEnv("DATABASE_URL"));
const testDbName = `${devDbUrl.pathname.slice(1)}_test${slot === 0 ? "" : `_${slot}`}`;

const admin = new SQL(devDbUrl.href);
const found = await admin`SELECT 1 FROM pg_database WHERE datname = ${testDbName}`;
if (found.length === 0) {
  await admin.unsafe(`CREATE DATABASE "${testDbName}"`);
}
await admin.close();

const testDbUrl = new URL(devDbUrl);
testDbUrl.pathname = `/${testDbName}`;
process.env.DATABASE_URL = testDbUrl.href;

const testRedisUrl = new URL(requireEnv("REDIS_URL"));
testRedisUrl.pathname = `/${1 + slot}`;
process.env.REDIS_URL = testRedisUrl.href;

const migrate = Bun.spawnSync(["bun", "run", "db:deploy"], {
  cwd: `${import.meta.dir}/..`,
  env: process.env,
  stdout: "pipe",
  stderr: "pipe",
});
if (migrate.exitCode !== 0) {
  throw new Error(`prisma migrate deploy が失敗:\n${migrate.stdout}\n${migrate.stderr}`);
}

// OIDC は作り物の IdP（@comu/fake-oidc）を相手にする。利用者は fakeUsers の admin と member
process.env.PUBLIC_ORIGIN = "https://comu.test";
process.env.OIDC_CLIENT_ID = "comu-test";
process.env.OIDC_CLIENT_SECRET = "comu-test-secret";
process.env.OIDC_ADMIN_GROUP = fakeUsers.admin.groups[0];
// Home Assistant は必ず要るので、api の全体（app.ts）は、作り物の HA につなぐ（開発の HA には、つながない）。
// カメラも機器も無く、照明は、初めからある light.fake_lamp だけ（switches.acceptance.test.ts が使う）。
// HA の働きを確かめる試験（homeassistant・cameras・switches）は、作り物の HA か、手で書いた ports を、自分で立てる
const homeAssistant = await startFakeHomeAssistant({ token: "comu-test-home-assistant-token" });
process.env.HOME_ASSISTANT_URL = homeAssistant.url;
process.env.HOME_ASSISTANT_TOKEN = "comu-test-home-assistant-token";
// 全体の試験が、この HA のカメラと、カメラの 1 枚を動かせるように、置いておく（test/home-assistant.ts の testHomeAssistant）
setTestHomeAssistant(homeAssistant);
// 絵の特徴を取るモデルは、本物（DINO）ではなく、色の平均を出すだけの小さい ONNX（開発の `.env` の物は使わない）。
// 車が家にあるかは、1 秒ごとに確かめる（car.acceptance.test.ts が、見張りで様子が変わるのを待つ）
process.env.VISION_MODEL_PATH = `${import.meta.dir}/../src/modules/vision/testdata/tiny-cls.onnx`;
process.env.CAR_CHECK_SECONDS = "1";
// LLM も同じ（試験は、作り物の口を、自分で起こして渡す）
delete process.env.LLM_BASE_URL;
delete process.env.LLM_MODEL;
delete process.env.LLM_API_KEY;
delete process.env.LLM_EFFORT;
const idp = await startFakeOidc({
  clientId: process.env.OIDC_CLIENT_ID,
  clientSecret: process.env.OIDC_CLIENT_SECRET,
  redirectUris: [`${process.env.PUBLIC_ORIGIN}/api/auth/callback`],
});
process.env.OIDC_ISSUER = idp.issuer;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} が無い`);
  return value;
}
