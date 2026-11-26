import { Capacitor } from "@capacitor/core";

/**
 * タブレットのアプリ（APK）の中で動いているか。ブラウザでは false。
 * アプリの中の画面は、人のログインを出さず、タブレットの登録から始める。
 */
export const isTabletApp: boolean = Capacitor.isNativePlatform();

/**
 * アプリ（APK）の版と、作った時（例: 「0.1.0・11/26 23:59」）。APK を作る時に入る（`VITE_APP_BUILD`）。
 * どの APK が入っているかを、タブレットの画面で確かめるために出す。ブラウザでは null。
 */
export const appBuild: string | null = import.meta.env.VITE_APP_BUILD ?? null;
