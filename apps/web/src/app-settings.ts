import { isTabletApp } from "./tablet-app";

/**
 * アプリの設定（つなぐ先のサーバー）への入口。
 * 設定そのものは、APK の中の 1 枚のページ（apps/tablet/shell/index.html）が受け持つ。画面からは、それを開くだけ。
 * 開く口は、Android の側が WebView に入れる（`window.comuShell`。apps/tablet/android/…/ShellSettings.java）。
 * ブラウザと、口の無い古い APK では、何もできない（`canOpenAppSettings` が false）。
 */
type Shell = { openSettings?: () => void };

const shell = (window as { comuShell?: Shell }).comuShell;

/** アプリの設定を開けるか。 */
export const canOpenAppSettings: boolean = isTabletApp && typeof shell?.openSettings === "function";

/** アプリの設定（つなぐ先を変える画面）を開く。サーバーの画面からは離れる。 */
export function openAppSettings(): void {
  if (!canOpenAppSettings) return;
  // Android の口は、持ち主（comuShell）から呼ばないと動かない
  shell?.openSettings?.();
}
