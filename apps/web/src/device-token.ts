import { Preferences } from "@capacitor/preferences";
import { isTabletApp } from "./tablet-app";

/**
 * 端末トークンの置き場所。
 * ブラウザでは localStorage。タブレットのアプリ（APK）では Capacitor の保存先（アプリの設定の領域）に置く。
 * WebView のデータ（localStorage）は、端末の掃除などで消されることがあり、消えると登録し直しになるため。
 *
 * アプリの保存先は読むのに待ちが要るので、起動の時に 1 度読み（`loadDeviceToken`）、あとは手元の写しを使う。
 */
const KEY = "comu.deviceToken";

/**
 * アプリの保存先での名前。アプリの保存先は、つなぐ先（サーバー）が変わっても同じ所なので、つなぐ先ごとに分ける
 * （ほかのサーバーへ、この家のトークンを送らない。つなぐ先を戻せば、登録も戻る）。
 */
const appKey = () => `${KEY}@${window.location.origin}`;

/** アプリの中だけで使う、手元の写し。 */
let inApp: string | null = null;

/** 画面を描く前に 1 度呼ぶ。アプリの保存先からトークンを読んでおく（ブラウザでは何もしない）。 */
export async function loadDeviceToken(): Promise<void> {
  if (!isTabletApp) return;
  try {
    inApp = (await Preferences.get({ key: appKey() })).value;
    if (inApp !== null) return;
    // つなぐ先ごとに分ける前の APK で登録したタブレット: 前の名前の物を、いまの先の物として引き継ぐ
    const before = (await Preferences.get({ key: KEY })).value;
    if (before === null) return;
    inApp = before;
    await Preferences.set({ key: appKey(), value: before });
    await Preferences.remove({ key: KEY });
  } catch (error) {
    // 読めない時は、登録していない扱いで始める
    console.error("端末トークンを読めない", error);
  }
}

export function getDeviceToken(): string | null {
  if (isTabletApp) return inApp;
  try {
    return localStorage.getItem(KEY);
  } catch {
    // 保存先が使えないブラウザ（プライベートモードなど）では、登録していない扱いにする
    return null;
  }
}

export function setDeviceToken(token: string): void {
  if (isTabletApp) {
    inApp = token;
    Preferences.set({ key: appKey(), value: token }).catch((error) => {
      console.error("端末トークンを保存できない", error);
    });
    return;
  }
  localStorage.setItem(KEY, token);
}

export function clearDeviceToken(): void {
  if (isTabletApp) {
    inApp = null;
    Preferences.remove({ key: appKey() }).catch((error) => {
      console.error("端末トークンを消せない", error);
    });
    return;
  }
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 消せない時は、もともと保存もできていない
  }
}
