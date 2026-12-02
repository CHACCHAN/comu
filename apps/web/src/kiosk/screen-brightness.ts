import { ScreenBrightness } from "@capacitor-community/screen-brightness";
import { isTabletApp } from "../tablet-app";

/** 端末の設定の明るさに戻す（Android の「アプリは決めない」の値）。 */
const SYSTEM_DEFAULT = -1;

/**
 * ディスプレイの明るさを、決めた明るさ（%）にする。null は、端末の設定の明るさに戻す。
 * 効くのは、タブレットのアプリ（APK）の中だけ。ブラウザは明るさを変えられないので、何もしない。
 */
export function setDisplayBrightness(percent: number | null): void {
  if (!isTabletApp) return;
  const brightness = percent === null ? SYSTEM_DEFAULT : Math.min(Math.max(percent, 0), 100) / 100;
  // 実機で確かめる時の手がかり（adb logcat に出る）
  console.info(`comu: ディスプレイの明るさ → ${percent === null ? "端末の設定" : `${percent}%`}`);
  ScreenBrightness.setBrightness({ brightness }).catch((error) => {
    console.error("comu: ディスプレイの明るさを変えられない", error);
  });
}
