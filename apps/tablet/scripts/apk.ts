// タブレットの APK を作る。APK は殻で、中の WebView が、つなぐ先のサーバーの画面を開く。
// 画面を直しても、APK は作り直さなくてよい（作り直すのは、WebView の外の事を変えた時だけ）。
// つなぐ先は、タブレットで変えられる（アプリの設定）。ここで決めるのは、初めの先だけ。
//   bun run apk                      … デバッグ用。初めの先は、開発の入口（PUBLIC_ORIGIN）
//   COMU_TABLET_SERVER=https://comu.example.com bun run apk    … デバッグ用。初めの先を、ほかのサーバーにする
//   bun run apk:release              … 本番用（リリースの workflow が呼ぶ）。本番の鍵で署名する。環境変数:
//       COMU_TABLET_SERVER              初めの先。無ければ、決めない（初めて起こした時に、タブレットで入れる）
//       COMU_TABLET_VERSION             版（例: 1.2.3。無ければ package.json の version）
//       COMU_TABLET_KEYSTORE            署名の鍵のファイル（必須）
//       COMU_TABLET_KEYSTORE_PASSWORD・COMU_TABLET_KEY_ALIAS・COMU_TABLET_KEY_PASSWORD（必須）
// できた APK は apps/tablet/out/comu-debug.apk（本番用は out/comu-<版>.apk）。
//
// すること: 中に入れる 1 枚のページ（shell/index.html。アプリの設定と、サーバーに届かない時の画面）を
//   Android のプロジェクトへ写す（cap sync）→ 初めの先と版を、アプリの設定に書く → Gradle で APK にする。
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { TABLET_APP_USER_AGENT } from "@comu/shared";

const tablet = resolve(import.meta.dir, "..");
const repo = resolve(tablet, "../..");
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

/** 本番用（本番の鍵で署名した、デバッグできない APK）を作るか。 */
const release = process.argv.includes("--release");

// 初めの先。デバッグ用は、言わなければ開発の入口。本番用は、言わなければ決めない
// （うっかり、開発の入口につなぐ APK を配らないように、本番用は開発の入口には戻らない）
const serverInput = release
  ? process.env.COMU_TABLET_SERVER
  : (process.env.COMU_TABLET_SERVER ?? process.env.PUBLIC_ORIGIN);
let server: string | null = null;
if (serverInput) {
  if (!URL.canParse(serverInput)) fail(`つなぐ先が URL になっていない: ${serverInput}`);
  const url = new URL(serverInput);
  if (url.protocol !== "https:") {
    fail(`つなぐ先は https だけ（カメラとマイクが https でしか使えない）: ${url.origin}`);
  }
  server = url.origin;
}

const version = await appVersion();
if (release) await checkReleaseKey();

console.log(`版: ${version.name}（${version.code}）${release ? "・本番用" : "・デバッグ用"}`);
console.log(
  server === null
    ? "初めの先: 決めない（初めて起こした時に、タブレットで入れる）"
    : `初めの先: ${server}${server === process.env.PUBLIC_ORIGIN ? "（開発の入口）" : ""}`,
);

// 1. 開発の入口は自己署名なので、その認証局を、デバッグ用の APK にだけ信頼させる
//    （つなぐ先は、あとからタブレットで変えられるので、デバッグ用には、いつも入れておく）
await rm(join(android, "app/src/debug"), { recursive: true, force: true });
if (!release) {
  const ca = await readDevCa();
  await mkdir(join(debugRes, "raw"), { recursive: true });
  await mkdir(join(debugRes, "xml"), { recursive: true });
  await writeFile(join(debugRes, "raw/comu_dev_ca.crt"), ca);
  await writeFile(join(debugRes, "xml/network_security_config.xml"), DEV_NETWORK_SECURITY_CONFIG);
  console.log("開発の入口の証明書を、この APK に信頼させる");
}

// 2. デバッグ用の署名の鍵。同じ鍵で署名した APK だけが、入っている APK を上書きできる（登録が残る）。
//    開発コンテナを作り直しても変わらないように、リポジトリの中に置く（git には入れない）。
//    本番用の鍵は、ここでは作らない（環境変数でもらう。android/app/build.gradle の signingConfigs.release が読む）
if (!release && !(await Bun.file(debugKeystore).exists())) {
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

// 3. ページ（shell/）とプラグインを Android のプロジェクトへ写す
await run(["bunx", "cap", "sync", "android"], tablet);

// 4. 初めの先と版を、アプリの設定（cap sync が写した物。git には入らない）に書く。
//    server.url: 初めの先（MainActivity が、アプリの設定で決めた先が無い時に使う）。
//    appendUserAgent: 画面が、どの APK かを読む印（例: ComuTablet/1.2.3 (11/28 12:30)）
const syncedConfigPath = join(android, "app/src/main/assets/capacitor.config.json");
const syncedConfig = (await Bun.file(syncedConfigPath).json()) as {
  server?: Record<string, unknown>;
};
await writeFile(
  syncedConfigPath,
  `${JSON.stringify(
    {
      ...syncedConfig,
      server: { ...syncedConfig.server, ...(server === null ? {} : { url: server }) },
      appendUserAgent: `${TABLET_APP_USER_AGENT}/${version.name} (${builtAt()})`,
    },
    null,
    2,
  )}\n`,
);

// 5. APK にする
await run(
  [
    "./gradlew",
    "--console=plain",
    `-PcomuVersionName=${version.name}`,
    `-PcomuVersionCode=${version.code}`,
    release ? "assembleRelease" : "assembleDebug",
  ],
  android,
  { ANDROID_HOME: process.env.ANDROID_HOME ?? "/opt/android-sdk" },
);

const built = release ? "release/app-release.apk" : "debug/app-debug.apk";
const out = join(tablet, release ? `out/comu-${version.name}.apk` : "out/comu-debug.apk");
await mkdir(join(tablet, "out"), { recursive: true });
await cp(join(android, "app/build/outputs/apk", built), out);
const { size } = await stat(out);
console.log(`\nできた: ${out}（${(size / 1024 / 1024).toFixed(1)} MB）`);
if (!release) console.log("タブレットへ入れる: bun run apk:install");

/**
 * アプリの版。名前（例: 1.2.3）は、COMU_TABLET_VERSION か、package.json の version。
 * 番号（Android が、新しい・古いを比べる数）は、名前から作る: 1.2.3 → 10203。
 */
async function appVersion(): Promise<{ name: string; code: number }> {
  const name =
    process.env.COMU_TABLET_VERSION ??
    ((await Bun.file(join(tablet, "package.json")).json()) as { version: string }).version;
  const parts = name.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (parts === null) fail(`版は「数.数.数」（例: 1.2.3）で書く: ${name}`);
  const [major, minor, patch] = parts.slice(1).map(Number) as [number, number, number];
  if (minor > 99 || patch > 99) fail(`版の 2 つ目と 3 つ目は 99 まで: ${name}`);
  return { name, code: major * 10000 + minor * 100 + patch };
}

/** 本番の署名の鍵が、そろっているかを確かめる（Gradle の分かりにくい失敗の前に、ここで止める）。値は出さない。 */
async function checkReleaseKey() {
  const names = [
    "COMU_TABLET_KEYSTORE",
    "COMU_TABLET_KEYSTORE_PASSWORD",
    "COMU_TABLET_KEY_ALIAS",
    "COMU_TABLET_KEY_PASSWORD",
  ];
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) fail(`本番の署名の鍵が足りない。環境変数が要る: ${missing.join("・")}`);
  if (!(await Bun.file(process.env.COMU_TABLET_KEYSTORE ?? "").exists())) {
    fail("本番の署名の鍵のファイル（COMU_TABLET_KEYSTORE）が無い");
  }
}

/** APK を作った時（例: 「11/26 23:59」）。版と一緒に、タブレットの画面の下の帯に出て、どの APK が入っているかが分かる。 */
function builtAt(): string {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getMonth() + 1}/${now.getDate()} ${two(now.getHours())}:${two(now.getMinutes())}`;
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
