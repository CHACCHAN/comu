// タブレットのアプリ（APK）の中の WebView を、Chromium の中に再現する道具。
// アプリは殻で、中の WebView が、サーバーの画面を開く。実機の WebView と同じ所:
//   - 画面は、サーバーが配る物（ほかの試験と同じ入口。origin も同じ）
//   - Capacitor の橋（native-bridge.js）は本物。`Capacitor.isNativePlatform()` が true になる
//   - ブラウザの名乗り（User-Agent）の後ろに、アプリの版が付く
// 作り物の所: 橋の向こう（Android の側）。要るのは保存先（Preferences）・画面の明るさ（ScreenBrightness）・
// 通話の音量（CallAudio）・アプリの設定（`window.comuShell`。つなぐ先）だけなので、試験の側の入れ物（`FakeTablet`）で代える。
// APK の中の 1 枚のページ（apps/tablet/shell/index.html。アプリの設定と、サーバーに届かない時の画面）は、
// 実機と同じ URL（`SHELL_URL`）で開く。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TABLET_APP_MIN_VERSION, TABLET_APP_ORIGIN, TABLET_APP_USER_AGENT } from "@comu/shared";
import { type Browser, type BrowserContext, devices, type Page } from "@playwright/test";
import { ORIGIN } from "./stack/env";
import { closeAfterTest, VIEWPORT } from "./support";

const tabletDir = fileURLToPath(new URL("../../tablet/", import.meta.url));

/**
 * 試験のアプリの版と、作った時。画面の「その他」に「アプリ 0.1.0・e2e」の形で出る。
 * 版は、言わなければ、画面が要る版（`TABLET_APP_MIN_VERSION`。古くない）。`newTablet({ version })` で変えられる。
 */
export const APP_BUILD = `${TABLET_APP_MIN_VERSION}・e2e`;
const userAgentOf = (version: string) =>
  `${devices["Desktop Chrome"].userAgent} ${TABLET_APP_USER_AGENT}/${version} (e2e)`;

/** 作り物のタブレット（橋の向こう）。ページを開き直しても残る。 */
export type FakeTablet = {
  /** アプリの保存先（Android では、アプリの設定の領域）。 */
  storage: Map<string, string>;
  /** 画面の明るさ（0〜1）。-1 は、端末の設定のまま。 */
  brightness: number;
  /** 画面が決めた通話の音量（%）の、決めた順。 */
  callVolumes: number[];
  /** アプリの設定の、つなぐ先。まだ決めていなければ、空。 */
  server: string;
  /** サーバーの画面から「つなぐ先を変える」を押した印（APK の中のページが、1 度だけ読む）。 */
  settingsRequested: boolean;
  /** アプリの版（名乗りに入る）。 */
  version: string;
};

/** 作り物のタブレット。つなぐ先は、言わなければ e2e の入口（`server: ""` で、まだ決めていないアプリになる）。 */
export function newTablet(options: { server?: string; version?: string } = {}): FakeTablet {
  return {
    storage: new Map(),
    brightness: -1,
    callVolumes: [],
    server: options.server ?? ORIGIN,
    settingsRequested: false,
    version: options.version ?? TABLET_APP_MIN_VERSION,
  };
}

/** APK の中の 1 枚のページの URL。Capacitor が、この origin で出す。 */
export const SHELL_URL = `${TABLET_APP_ORIGIN}/index.html`;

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
  options: { key?: string; value?: string; brightness?: number; percent?: number };
};

/** 橋の向こう（Android の側）の代わり。保存先（Preferences）・画面の明るさ（ScreenBrightness）・通話の音量（CallAudio）に答える。 */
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
    case "CallAudio.setVolume":
      tablet.callVolumes.push(options.percent ?? -1);
      return ok({ index: Math.round(((options.percent ?? 0) * 15) / 100), max: 15 });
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

/** アプリの設定（Android の側の ShellSettings）の代わり。 */
function answerShell(tablet: FakeTablet, method: string, value?: string): string | boolean {
  switch (method) {
    case "getServer":
      return tablet.server;
    case "takeSettingsRequest": {
      const requested = tablet.settingsRequested;
      tablet.settingsRequested = false;
      return requested;
    }
    case "openSettings":
      tablet.settingsRequested = true;
      return true;
    case "setServer":
      tablet.server = value ?? "";
      return tablet.server;
    default:
      throw new Error(`e2e の作り物には無い: comuShell.${method}`);
  }
}

/** アプリの WebView と同じ入れ物（橋・名乗り・タブレットの大きさ）を作る。 */
async function newAppContext(browser: Browser, tablet: FakeTablet): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: VIEWPORT.tablet,
    hasTouch: true,
    userAgent: userAgentOf(tablet.version),
  });
  closeAfterTest(context);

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
      ["CallAudio", ["setVolume"]],
    ].map(([name, methods]) => ({
      name,
      methods: methods.map((method) => ({ name: method, rtype: "promise" })),
    }));
  `);

  // アプリの設定（window.comuShell）。実機では、Android の側が答え、ページを切り替える・アプリを開き直す。
  // ここでは、答えは試験の側、ページの切り替えはブラウザ（開き直しは、新しい先を開くことで代える）
  await context.exposeBinding("comuE2eShell", (_source, method: string, value?: string) =>
    answerShell(tablet, method, value),
  );
  await context.addInitScript(`
    window.comuShell = {
      getServer: () => window.comuE2eShell("getServer"),
      takeSettingsRequest: () => window.comuE2eShell("takeSettingsRequest"),
      openSettings() {
        window.comuE2eShell("openSettings").then(() => window.location.assign(${JSON.stringify(SHELL_URL)}));
      },
      setServer(url) {
        // 実機と同じに、APK の中のページからの時だけ聞く
        if (window.location.origin !== ${JSON.stringify(TABLET_APP_ORIGIN)}) return;
        window.comuE2eShell("setServer", url).then((server) => window.location.replace(server + "/"));
      },
    };
  `);

  // APK の中の 1 枚のページ
  const shell = readFileSync(join(tabletDir, "shell/index.html"), "utf8");
  await context.route(SHELL_URL, (route) =>
    route.fulfill({ contentType: "text/html", body: shell }),
  );
  return context;
}

/**
 * アプリを、新しいブラウザで開く（まだ読み込まない）。`page.goto("/")` で、サーバーの画面が開き、
 * `page.goto(SHELL_URL)` で、APK の中の 1 枚のページ（サーバーに届かない時・つなぐ先を決めていない時に出る物）が開く。
 * 同じ `tablet` を渡して開き直すと、アプリを起動し直したのと同じになる。
 */
export async function openTabletApp(browser: Browser, tablet: FakeTablet): Promise<Page> {
  return (await newAppContext(browser, tablet)).newPage();
}
