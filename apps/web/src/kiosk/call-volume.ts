import { registerPlugin } from "@capacitor/core";
import { isTabletApp } from "../tablet-app";

/** APK の中のプラグイン（`apps/tablet/android/…/CallAudioPlugin.java`）。 */
type CallAudioPlugin = {
  setVolume(options: { percent: number }): Promise<{ index: number; max: number }>;
};

const CallAudio = registerPlugin<CallAudioPlugin>("CallAudio");

/**
 * 通話の音量（Android の「通話の音量」。%）を決める。通話の間、WebView の声は、この音量で鳴る。
 *
 * Android の Chromium は、マイクを開くと、エコーを消すために、端末を「通話」の状態にする（声はスピーカーから出るが、
 * 音量は「メディアの音量」でなく「通話の音量」になる）。画面からは、この状態を止められないので、
 * 通話が始まった時に、端末ごとの設定（`callVolume`）の音量にそろえる。
 * 効くのは、タブレットのアプリ（APK）の中だけ。ブラウザ・プラグインの無い古い APK では、何もしない。
 */
export function setCallVolume(percent: number): void {
  if (!isTabletApp) return;
  const clamped = Math.min(Math.max(Math.round(percent), 0), 100);
  // 実機で確かめる時の手がかり（adb logcat に出る）
  console.info(`comu: 通話の音量 → ${clamped}%`);
  CallAudio.setVolume({ percent: clamped }).catch((error) => {
    console.warn("comu: 通話の音量を変えられない（古い APK）", error);
  });
}
