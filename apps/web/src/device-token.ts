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

/** アプリの中だけで使う、手元の写し。 */
let inApp: string | null = null;

/** 画面を描く前に 1 度呼ぶ。アプリの保存先からトークンを読んでおく（ブラウザでは何もしない）。 */
export async function loadDeviceToken(): Promise<void> {
  if (!isTabletApp) return;
  try {
    inApp = (await Preferences.get({ key: KEY })).value;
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
    Preferences.set({ key: KEY, value: token }).catch((error) => {
      console.error("端末トークンを保存できない", error);
    });
    return;
  }
  localStorage.setItem(KEY, token);
}

export function clearDeviceToken(): void {
  if (isTabletApp) {
    inApp = null;
    Preferences.remove({ key: KEY }).catch((error) => {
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
