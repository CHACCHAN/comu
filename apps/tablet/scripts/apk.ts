// タブレットのデバッグ用の APK を作る。
//   bun run apk                      … 開発の入口（PUBLIC_ORIGIN）につなぐ APK
//   COMU_TABLET_SERVER=https://comu.example.com bun run apk    … ほかのサーバーにつなぐ APK
// できた APK は apps/tablet/out/comu-debug.apk。
//
// すること: 画面（apps/web）を、つなぐ先を入れてビルド → Android のプロジェクトへ写す（cap sync）→ Gradle で APK にする。
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const tablet = resolve(import.meta.dir, "..");
const repo = resolve(tablet, "../..");
const web = join(repo, "apps/web");
const android = join(tablet, "android");
/** デバッグ用の APK にだけ入る物の置き場所（git には入れない。毎回ここで作り直す）。 */
const debugRes = join(android, "app/src/debug/res");
/** デバッグ用の署名の鍵（android/app/build.gradle の signingConfigs.debug が読む）。 */
const debugKeystore = join(tablet, ".keys/debug.keystore");
/** 開発の入口（Caddy）が証明書を出す、内部の認証局の証明書。 */
const devCaPath = join(repo, ".devcontainer/caddy/data/caddy/pki/authorities/local/root.crt");

const DEV_NETWORK_SECURITY_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<!-- scripts/apk.ts が作った。開発の入口（Caddy の自己署名）につなぐ、デバッグ用の APK だけに入る -->
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="@raw/comu_dev_ca" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;

const serverInput = process.env.COMU_TABLET_SERVER ?? process.env.PUBLIC_ORIGIN;
if (!serverInput) {
  fail("つなぐ先が分からない。COMU_TABLET_SERVER（例: https://comu.example.com）を付けて呼ぶ");
}
const server = new URL(serverInput);
if (server.protocol !== "https:") {
  fail(`つなぐ先は https だけ（カメラとマイクが https でしか使えない）: ${server.origin}`);
}
const isDevEntrance = server.origin === process.env.PUBLIC_ORIGIN;

console.log(`つなぐ先: ${server.origin}${isDevEntrance ? "（開発の入口）" : ""}`);

// 1. 画面を、つなぐ先を入れてビルドする。本番のイメージ用の apps/web/dist とは別の場所に出す
await run(["bunx", "vite", "build", "--outDir", join(tablet, "dist"), "--emptyOutDir"], web, {
  VITE_API_ORIGIN: server.origin,
  VITE_APP_BUILD: await buildLabel(),
});

// 2. 開発の入口は自己署名なので、その認証局をデバッグ用の APK にだけ信頼させる
await rm(join(android, "app/src/debug"), { recursive: true, force: true });
if (isDevEntrance) {
  const ca = await readDevCa();
  await mkdir(join(debugRes, "raw"), { recursive: true });
  await mkdir(join(debugRes, "xml"), { recursive: true });
  await writeFile(join(debugRes, "raw/comu_dev_ca.crt"), ca);
  await writeFile(join(debugRes, "xml/network_security_config.xml"), DEV_NETWORK_SECURITY_CONFIG);
  console.log("開発の入口の証明書を、この APK に信頼させる");
}

// 3. デバッグ用の署名の鍵。同じ鍵で署名した APK だけが、入っている APK を上書きできる（登録が残る）。
//    開発コンテナを作り直しても変わらないように、リポジトリの中に置く（git には入れない）
if (!(await Bun.file(debugKeystore).exists())) {
  await mkdir(join(tablet, ".keys"), { recursive: true });
  await run(
    [
      "keytool",
      "-genkeypair",
      "-keystore",
      debugKeystore,
      "-storepass",
      "android",
      "-keypass",
      "android",
      "-alias",
      "androiddebugkey",
      "-keyalg",
      "RSA",
      "-keysize",
      "2048",
      "-validity",
      "10950",
      "-dname",
      "CN=comu debug",
    ],
    tablet,
  );
}

// 4. 画面とプラグインを Android のプロジェクトへ写し、APK にする
await run(["bunx", "cap", "sync", "android"], tablet);
await run(["./gradlew", "--console=plain", "assembleDebug"], android, {
  ANDROID_HOME: process.env.ANDROID_HOME ?? "/opt/android-sdk",
});

const out = join(tablet, "out/comu-debug.apk");
await mkdir(join(tablet, "out"), { recursive: true });
await cp(join(android, "app/build/outputs/apk/debug/app-debug.apk"), out);
const { size } = await stat(out);
console.log(`\nできた: ${out}（${(size / 1024 / 1024).toFixed(1)} MB）`);
console.log("タブレットへ入れる: bun run apk:install");

/** アプリの版と、作った時（例: 「0.1.0・11/26 23:59」）。タブレットの画面の下の帯に出て、どの APK が入っているかが分かる。 */
async function buildLabel(): Promise<string> {
  const gradle = await Bun.file(join(android, "app/build.gradle")).text();
  const version = gradle.match(/versionName "([^"]+)"/)?.[1] ?? "?";
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  const at = `${now.getMonth() + 1}/${now.getDate()} ${two(now.getHours())}:${two(now.getMinutes())}`;
  return `${version}・${at}`;
}

/** 開発の入口の認証局の証明書を読む。Caddy（root）が作ったファイルなので、読めなければ sudo で読む。 */
async function readDevCa(): Promise<string> {
  const direct = Bun.file(devCaPath);
  let pem = await direct.text().catch(() => null);
  if (pem === null) {
    const sudo = Bun.spawnSync(["sudo", "-n", "cat", devCaPath], { stderr: "pipe" });
    if (sudo.exitCode === 0) pem = sudo.stdout.toString();
  }
  if (pem === null || !pem.includes("BEGIN CERTIFICATE")) {
    fail(`開発の入口の証明書を読めない: ${devCaPath}`);
  }
  return pem;
}

async function run(cmd: string[], cwd: string, extraEnv: Record<string, string> = {}) {
  console.log(`\n$ ${cmd.join(" ")}`);
  const child = Bun.spawn(cmd, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) fail(`失敗した（${code}）: ${cmd.join(" ")}`);
}

function fail(message: string): never {
  console.error(`apk: ${message}`);
  process.exit(1);
}
