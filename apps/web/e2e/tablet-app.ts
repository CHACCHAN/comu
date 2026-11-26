// タブレットのアプリ（APK）の中の画面を、Chromium の中に再現する道具。
// 実機の WebView と同じ所:
//   - 画面は、つなぐ先を入れてビルドした物（`VITE_API_ORIGIN`）。開発のサーバー（Vite）を通さない
//   - 画面の origin は `https://localhost`（Capacitor が APK の中の画面を出す origin）。api は別の origin になる
//   - Capacitor の橋（native-bridge.js）は本物。`Capacitor.isNativePlatform()` が true になる
// 作り物の所: 橋の向こう（Android の側）。要るのは保存先（Preferences）と画面の明るさ（ScreenBrightness）だけなので、
// 試験の側の入れ物（`FakeTablet`）で代える。
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TABLET_APP_ORIGIN } from "@comu/shared";
import type { Browser, Page } from "@playwright/test";
import { API_PORT, E2E_LIVEKIT_URL } from "./stack/env";
import { closeAfterTest, VIEWPORT } from "./support";

const webDir = fileURLToPath(new URL("..", import.meta.url));
const tabletDir = fileURLToPath(new URL("../../tablet/", import.meta.url));

/** アプリがつなぐ先。Vite のプロキシを通さず、e2e の api に直接つなぐ（CORS の返事を、api のものにするため）。 */
const SERVER = `http://localhost:${API_PORT}`;

/** 作り物のタブレット（橋の向こう）。ページを開き直しても残る。 */
export type FakeTablet = {
  /** アプリの保存先（Android では、アプリの設定の領域）。 */
  storage: Map<string, string>;
  /** 画面の明るさ（0〜1）。-1 は、端末の設定のまま。 */
  brightness: number;
};

export function newTablet(): FakeTablet {
  return { storage: new Map(), brightness: -1 };
}

let builtDir: string | undefined;

/** 画面を、アプリ用にビルドする（1 回だけ）。`bun run apk`（apps/tablet/scripts/apk.ts）がするのと同じビルド。 */
function buildAppScreen(): string {
  if (builtDir === undefined) {
    const dir = mkdtempSync(join(tmpdir(), "comu-tablet-app-"));
    execFileSync(
      "bunx",
      ["vite", "build", "--outDir", dir, "--emptyOutDir", "--logLevel", "warn"],
      {
        cwd: webDir,
        env: { ...process.env, VITE_API_ORIGIN: SERVER, VITE_APP_BUILD: "0.0.0・e2e" },
        stdio: "inherit",
      },
    );
    builtDir = dir;
  }
  return builtDir;
}

/** Capacitor が WebView に入れる橋（Android の側と話す所）。本物をそのまま使う。 */
function nativeBridgeScript(): string {
  const fromTablet = createRequire(join(tabletDir, "package.json"));
  const androidDir = join(fromTablet.resolve("@capacitor/android/package.json"), "..");
  return readFileSync(join(androidDir, "capacitor/src/main/assets/native-bridge.js"), "utf8");
}

type NativeCall = {
  callbackId: string;
  pluginId: string;
  methodName: string;
  options: { key?: string; value?: string; brightness?: number };
};

/** 橋の向こう（Android の側）の代わり。保存先（Preferences）と、画面の明るさ（ScreenBrightness）に答える。 */
function answerNative(tablet: FakeTablet, call: NativeCall) {
  const { callbackId, pluginId, methodName, options } = call;
  const ok = (result: object) => ({
    callbackId,
    pluginId,
    methodName,
    success: true,
    data: result,
  });
  const key = options.key ?? "";
  switch (`${pluginId}.${methodName}`) {
    case "Preferences.get":
      return ok({ value: tablet.storage.get(key) ?? null });
    case "Preferences.set":
      tablet.storage.set(key, options.value ?? "");
      return ok({});
    case "Preferences.remove":
      tablet.storage.delete(key);
      return ok({});
    case "ScreenBrightness.setBrightness":
      tablet.brightness = options.brightness ?? -1;
      return ok({});
    case "ScreenBrightness.getBrightness":
      return ok({ brightness: tablet.brightness });
    default:
      return {
        callbackId,
        pluginId,
        methodName,
        success: false,
        error: { message: `e2e の作り物には無い: ${pluginId}.${methodName}` },
      };
  }
}

/**
 * アプリの中の画面を、新しいブラウザで開く（まだ読み込まない。`page.goto("/")` で始まる）。
 * 同じ `tablet` を渡して開き直すと、アプリを起動し直したのと同じになる。
 */
export async function openTabletApp(browser: Browser, tablet: FakeTablet): Promise<Page> {
  const dist = buildAppScreen();
  const context = await browser.newContext({
    baseURL: TABLET_APP_ORIGIN,
    viewport: VIEWPORT.tablet,
    hasTouch: true,
  });
  closeAfterTest(context);

  // APK の中の画面を出す所（Capacitor の WebView の中のサーバー）。拡張子の無い道は、画面の入口を返す
  await context.route(`${TABLET_APP_ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = join(dist, path);
    const found = extname(path) !== "" && existsSync(file);
    return route.fulfill({ path: found ? file : join(dist, "index.html") });
  });

  // 橋: 実機と同じ順に入れる（入れ物 → 橋 → プラグインの一覧）
  await context.exposeBinding("comuE2eNative", (_source, json: string) =>
    answerNative(tablet, JSON.parse(json)),
  );
  await context.addInitScript(`
    window.androidBridge = {
      postMessage(json) {
        window.comuE2eNative(json).then((result) => window.Capacitor.fromNative(result));
      },
    };
    window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
  `);
  await context.addInitScript(nativeBridgeScript());
  await context.addInitScript(`
    window.Capacitor.PluginHeaders = [
      ["Preferences", ["get", "set", "remove"]],
      ["ScreenBrightness", ["setBrightness", "getBrightness"]],
    ].map(([name, methods]) => ({
      name,
      methods: methods.map((method) => ({ name: method, rtype: "promise" })),
    }));
  `);

  // アプリの画面は https、e2e の LiveKit は ws（暗号なし）で、ブラウザはこの組み合わせを断る（実機では LiveKit も wss）。
  // 合図の WebSocket だけ、試験の側（Node）が代わりにつないで、中身をそのまま渡す。
  // 映像・音声（WebRTC）は、ブラウザがそのまま直接つなぐ
  await context.routeWebSocket(`${E2E_LIVEKIT_URL}/**`, (inPage) => {
    const toServer = new WebSocket(inPage.url());
    toServer.binaryType = "arraybuffer";
    const waiting: Array<string | Buffer> = [];
    // Buffer は、中身を写してから渡す（WebSocket の型は、共有のメモリーに載った Buffer を受けない）
    const forward = (message: string | Buffer) =>
      toServer.send(typeof message === "string" ? message : new Uint8Array(message));
    toServer.onopen = () => waiting.splice(0).forEach(forward);
    toServer.onmessage = ({ data }) =>
      inPage.send(typeof data === "string" ? data : Buffer.from(data));
    toServer.onclose = ({ code, reason }) => void inPage.close({ code, reason });
    inPage.onMessage((message) => {
      if (toServer.readyState === WebSocket.OPEN) forward(message);
      else waiting.push(message);
    });
    inPage.onClose(() => toServer.close());
  });
  return context.newPage();
}
