import { canOpenAppSettings, openAppSettings } from "../app-settings";
import { appBuild } from "../tablet-app";
import { Button } from "./Button";

/**
 * アプリ（APK）の事。下の帯の端に出す: 入っているアプリの版と、アプリの設定（つなぐ先を変える）への入口。
 * ブラウザでは何も出さない。設定の口が無い古い APK では、版だけを出す。
 */
export function AppBuild() {
  if (appBuild === null && !canOpenAppSettings) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-1">
      {appBuild !== null && <p className="text-sm text-ink-soft tabular-nums">アプリ {appBuild}</p>}
      {canOpenAppSettings && (
        <Button variant="quiet" onClick={openAppSettings}>
          つなぐ先を変える
        </Button>
      )}
    </div>
  );
}
