package io.github.chacchan.comu;

import android.content.Context;
import android.media.AudioManager;
import android.os.Build;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 通話の音量（STREAM_VOICE_CALL）を決める。画面からは `CallAudio.setVolume({ percent })`
 * （apps/web/src/kiosk/call-volume.ts だけが呼ぶ）。
 *
 * Android の Chromium（WebView）は、マイクを開くと、エコーを消すために、端末を「通話」の状態にする
 * （AudioManager.MODE_IN_COMMUNICATION）。声はスピーカーから出るが、音量は「通話の音量」になり、
 * 低いままのことが多い。この状態は、画面からは止められない（止めると、エコーが消えない）ので、
 * 通話が始まった時に、管理者が端末ごとに決めた音量にそろえる。
 */
@CapacitorPlugin(name = "CallAudio")
public class CallAudioPlugin extends Plugin {

    private static final String TAG = "comu";

    @PluginMethod
    public void setVolume(PluginCall call) {
        Integer percent = call.getInt("percent");
        if (percent == null) {
            call.reject("percent（0〜100）が要る");
            return;
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        int stream = AudioManager.STREAM_VOICE_CALL;
        int max = audio.getStreamMaxVolume(stream);
        // 通話の音量は、0（消す）にはできない端末が多い。いちばん小さい値は、端末に尋ねる
        int min = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? audio.getStreamMinVolume(stream) : 0;
        int clamped = Math.max(0, Math.min(100, percent));
        int index = min + Math.round((max - min) * clamped / 100f);
        try {
            audio.setStreamVolume(stream, index, 0);
        } catch (SecurityException error) {
            Log.w(TAG, "通話の音量を変えられない", error);
            call.reject("通話の音量を変えられない", error);
            return;
        }
        Log.i(TAG, "通話の音量 → " + clamped + "%（" + index + " / " + max + "）");
        JSObject result = new JSObject();
        result.put("index", index);
        result.put("max", max);
        call.resolve(result);
    }
}
