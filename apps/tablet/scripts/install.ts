// 作った APK（apps/tablet/out/comu-debug.apk）を、adb でつながっているタブレットへ入れる。
//   bun run apk:install
// 先に、タブレットを adb（Wi-Fi）でつないでおく。Android 11 から上は、タブレットの
// 「開発者向けオプション → ワイヤレス デバッグ」で:
//   adb pair <IP>:<ペア設定のポート>   （出ている 6 桁の番号を入れる。最初の 1 回だけ）
//   adb connect <IP>:<ポート>
import { join, resolve } from "node:path";

const apk = join(resolve(import.meta.dir, ".."), "out/comu-debug.apk");
const adb = join(process.env.ANDROID_HOME ?? "/opt/android-sdk", "platform-tools/adb");

if (!(await Bun.file(apk).exists())) {
  console.error("install: APK がまだ無い。先に bun run apk");
  process.exit(1);
}
// -r: 入れ直し（登録は残る）
const child = Bun.spawn([adb, "install", "-r", apk], { stdout: "inherit", stderr: "inherit" });
process.exit(await child.exited);
