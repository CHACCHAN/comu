import { Capacitor } from "@capacitor/core";
import { isTabletAppOutdated, tabletAppBuildOf } from "@comu/shared";

/**
 * タブレットのアプリ（APK）の中で動いているか。ブラウザでは false。
 * アプリは殻で、中の WebView がサーバーの画面（これ）を開く。アプリの中では、人のログインを出さず、タブレットの登録から始める。
 */
export const isTabletApp: boolean = Capacitor.isNativePlatform();

const build = tabletAppBuildOf(navigator.userAgent);

/**
 * アプリ（APK）の版と、作った時（例: 「0.1.0・11/26 23:59」）。アプリが、ブラウザの名乗り（User-Agent）に入れている。
 * どの APK が入っているかを、タブレットの画面で確かめるために出す。ブラウザでは null。
 */
export const appBuild: string | null = build === null ? null : `${build.version}・${build.builtAt}`;

/**
 * 入っているアプリ（APK）が、画面が要る版（`TABLET_APP_MIN_VERSION`）より古いか。ブラウザでは false。
 * 古いアプリでも、画面は動く（足りないプラグインの働きだけが、黙って無くなる）。管理者が、新しい APK を入れる。
 */
export const appOutdated: boolean = isTabletAppOutdated(build?.version);
