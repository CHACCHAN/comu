import { appBuild } from "../tablet-app";

/** 入っているアプリ（APK）の版。下の帯の端に、小さく出す。ブラウザでは何も出さない。 */
export function AppBuild() {
  if (appBuild === null) return null;
  return <p className="text-sm text-ink-soft tabular-nums">アプリ {appBuild}</p>;
}
